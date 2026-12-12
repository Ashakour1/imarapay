// Merchant dashboard: the business's own details (/panel/merchant).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { PASSWORD, cleanup, client, disconnect, email, prisma, signedUpBusiness, startServer } from "./helpers.js";

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

// Adds a user with this role to the business and returns a client signed in as them.
const signedInUser = async (merchantId, role) => {
  const address = email(role);
  await prisma.merchantUser.create({
    data: { merchantId, fullName: `Test ${role}`, email: address, role, passwordHash: await bcrypt.hash(PASSWORD, 4) },
  });
  const api = client(server.base);
  await api.post("/panel/auth/login", { email: address, password: PASSWORD });
  return api;
};

test("the owner saves details, and /me shows them", async () => {
  const { api } = await signedUpBusiness(server.base);

  const res = await api.patch("/panel/merchant", { tradingName: "Shiny Shop", website: "https://shiny.so" });
  assert.equal(res.status, 200);

  const me = await api.get("/panel/me");
  assert.equal(me.body.merchant.tradingName, "Shiny Shop");
  assert.equal(me.body.merchant.website, "https://shiny.so");
});

test("an admin can save details too", async () => {
  const { merchant } = await signedUpBusiness(server.base);
  const api = await signedInUser(merchant.id, "admin");

  assert.equal((await api.patch("/panel/merchant", { tradingName: "Admin Edit" })).status, 200);
});

test("the country can't be changed by the business", async () => {
  const { api } = await signedUpBusiness(server.base);
  await api.patch("/panel/merchant", { tradingName: "Shop", country: "KE" });

  const me = await api.get("/panel/me");
  assert.equal(me.body.merchant.country, "SO");
});

test("developers and viewers can't change details", async () => {
  const { merchant } = await signedUpBusiness(server.base);

  for (const role of ["developer", "viewer"]) {
    const api = await signedInUser(merchant.id, role);
    assert.equal((await api.patch("/panel/merchant", { tradingName: "Nope" })).status, 403, role);
  }
});

test("details are locked while documents are in review", async () => {
  const { api, merchant } = await signedUpBusiness(server.base);
  await prisma.merchant.update({ where: { id: merchant.id }, data: { kybStatus: "submitted" } });

  assert.equal((await api.patch("/panel/merchant", { tradingName: "Changed" })).status, 400);
});

test("everyone on the team can see it", async () => {
  const { api } = await signedUpBusiness(server.base);
  const res = await api.get("/panel/team");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.data[0].role, "owner");
});
