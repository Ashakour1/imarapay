// Sign-in for staff (/admin) and for businesses (/panel).
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD, cleanup, client, createStaff, disconnect, email, newBusiness, prisma, startServer } from "./helpers.js";

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

describe("Staff sign-in (/admin)", () => {
  test("/admin/me without signing in is refused", async () => {
    const res = await client(server.base).get("/admin/me");
    assert.equal(res.status, 401);
  });

  test("wrong password and unknown email give the same message", async () => {
    const staff = await createStaff();
    const api = client(server.base);

    const wrongPassword = await api.post("/admin/auth/login", { email: staff.email, password: "not-the-password" });
    const unknownEmail = await api.post("/admin/auth/login", { email: email("nobody"), password: PASSWORD });

    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.equal(wrongPassword.body.message, "Email or password is incorrect");
    assert.equal(unknownEmail.body.message, wrongPassword.body.message);
  });

  test("signing in sets a safe cookie and /admin/me works", async () => {
    const staff = await createStaff({ role: "finance" });
    const api = client(server.base);

    // Email typed with spaces and capitals still works.
    const login = await api.post("/admin/auth/login", { email: `  ${staff.email.toUpperCase()} `, password: PASSWORD });
    assert.equal(login.status, 200);
    assert.equal(login.body.role, "finance");
    assert.equal(login.body.passwordHash, undefined, "password hash must never be sent");

    const session = login.setCookies.find((c) => c.startsWith("imp_staff="));
    assert.match(session, /HttpOnly/i, "page scripts can't read the session");
    assert.match(session, /Path=\/admin/, "only sent to /admin");
    assert.ok(api.jar.imp_csrf, "CSRF cookie is set");

    const me = await api.get("/admin/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.email, staff.email);
  });

  test("a suspended staff member can't sign in", async () => {
    const staff = await createStaff({ status: "suspended" });
    const res = await client(server.base).post("/admin/auth/login", { email: staff.email, password: PASSWORD });
    assert.equal(res.status, 403);
  });

  test("suspending someone signs them out at once", async () => {
    const staff = await createStaff();
    const api = client(server.base);
    await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });

    await prisma.user.update({ where: { id: staff.id }, data: { status: "suspended" } });

    assert.equal((await api.get("/admin/me")).status, 401);
  });

  test("raising sessionVersion signs out every device", async () => {
    const staff = await createStaff();
    const api = client(server.base);
    await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });

    await prisma.user.update({ where: { id: staff.id }, data: { sessionVersion: { increment: 1 } } });

    assert.equal((await api.get("/admin/me")).status, 401);
  });

  test("signing out ends the session", async () => {
    const staff = await createStaff();
    const api = client(server.base);
    await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });

    await api.post("/admin/auth/logout");

    assert.equal((await api.get("/admin/me")).status, 401);
  });

  test("a staff cookie can't open the merchant side", async () => {
    const staff = await createStaff();
    const api = client(server.base);
    await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });

    assert.equal((await api.get("/panel/me")).status, 401);
  });

  test("after 10 wrong passwords, sign-in is blocked", async () => {
    const staff = await createStaff();
    const api = client(server.base);
    for (let i = 0; i < 10; i++) {
      await api.post("/admin/auth/login", { email: staff.email, password: "wrong-password" });
    }

    const res = await api.post("/admin/auth/login", { email: staff.email, password: PASSWORD });

    assert.equal(res.status, 429);
    assert.match(res.body.message, /Too many attempts/);
  });
});

describe("Business sign-up and sign-in (/panel)", () => {
  test("bad sign-up details are refused with a message per field", async () => {
    const res = await client(server.base).post("/panel/auth/register", {
      legalName: "x",
      country: "Somalia",
      businessType: "shop",
      owner: { fullName: "A", email: "not-an-email", password: "short" },
    });

    assert.equal(res.status, 400);
    assert.ok(res.body.fields.legalName);
    assert.ok(res.body.fields.country);
    assert.ok(res.body.fields.businessType);
  });

  test("signing up creates the business and its owner, and signs them in", async () => {
    const api = client(server.base);
    const body = newBusiness();

    const res = await api.post("/panel/auth/register", body);

    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, "owner");
    assert.equal(res.body.merchant.legalName, "Test Shop Ltd");
    assert.equal(res.body.merchant.status, "pending", "new businesses wait for approval");
    assert.ok(api.jar.imp_session, "signed in straight away");

    const me = await api.get("/panel/me");
    assert.equal(me.status, 200);
    assert.equal(me.body.counts.users, 1);
  });

  test("the same email can't sign up twice", async () => {
    const body = newBusiness();
    await client(server.base).post("/panel/auth/register", body);

    const again = await client(server.base).post("/panel/auth/register", newBusiness({ owner: body.owner }));

    assert.equal(again.status, 400);
    assert.match(again.body.message, /already has an account/);
  });

  test("sign out, then sign in again", async () => {
    const api = client(server.base);
    const body = newBusiness();
    await api.post("/panel/auth/register", body);

    await api.post("/panel/auth/logout");
    assert.equal((await api.get("/panel/me")).status, 401);

    const login = await api.post("/panel/auth/login", { email: body.owner.email, password: PASSWORD });
    assert.equal(login.status, 200);
    assert.equal(login.body.user.fullName, "Test Owner");
    assert.equal((await api.get("/panel/me")).status, 200);
  });

  test("someone invited without a password can't sign in yet", async () => {
    const owner = newBusiness();
    const { body } = await client(server.base).post("/panel/auth/register", owner);
    const invited = await prisma.merchantUser.create({
      data: { merchantId: body.merchant.id, fullName: "Invited", email: email("invited"), role: "viewer" },
    });

    const res = await client(server.base).post("/panel/auth/login", { email: invited.email, password: "" + PASSWORD });

    assert.equal(res.status, 401);
  });

  test("people in a closed business are signed out and can't sign in", async () => {
    const api = client(server.base);
    const body = newBusiness();
    const { body: me } = await api.post("/panel/auth/register", body);

    await prisma.merchant.update({ where: { id: me.merchant.id }, data: { status: "closed" } });

    assert.equal((await api.get("/panel/me")).status, 401);
    const login = await client(server.base).post("/panel/auth/login", { email: body.owner.email, password: PASSWORD });
    assert.equal(login.status, 403);
  });
});
