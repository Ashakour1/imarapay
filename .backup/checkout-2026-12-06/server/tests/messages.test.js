// Website contact form (/public/contact) and the admin Messages page (/admin/messages).
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { cleanup, disconnect, email, prisma, signedInStaff, startServer } from "./helpers.js";

let server;
let admin;

before(async () => {
  server = await startServer();
  admin = await signedInStaff(server.base, "super_admin");
});

after(async () => {
  await cleanup();
  await server.stop();
  await disconnect();
});

const send = async (body, origin = "http://localhost:3001") => {
  const res = await fetch(`${server.base}/public/contact`, { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json(), cors: res.headers.get("access-control-allow-origin") };
};
const form = (extra = {}) => ({ first_name: "Amina", last_name: "Hassan", email: email("contact"), company: "Hassan Foods", country: "Somalia", volume: "$10k – $100k", message: "We'd like to take EVC Plus payments in our shop.", ...extra });

describe("Website contact form", () => {
  test("saves the message and lets the website call it", async () => {
    const body = form();
    const res = await send(body);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.cors, "http://localhost:3001");
    const saved = await prisma.contactMessage.findFirst({ where: { email: body.email } });
    assert.equal(saved.status, "new");
    assert.equal(saved.company, "Hassan Foods");
  });

  test("explains what's wrong, in the shape the website reads", async () => {
    const res = await send(form({ message: "hi" }));
    assert.equal(res.status, 400);
    assert.match(res.body.error.message, /at least 10/);
  });

  test("quietly drops bots that fill the hidden field", async () => {
    const body = form({ website: "http://spam.example" });
    assert.equal((await send(body)).status, 201);
    assert.equal(await prisma.contactMessage.count({ where: { email: body.email } }), 0);
  });
});

describe("Messages page", () => {
  test("lists, searches, assigns, notes and finishes a message", async () => {
    const body = form({ company: `Unique Co ${Date.now()}` });
    await send(body);

    const list = await admin.get(`/admin/messages?status=new&q=${encodeURIComponent(body.company)}`);
    assert.equal(list.status, 200, JSON.stringify(list.body));
    assert.equal(list.body.data.length, 1);
    const m = list.body.data[0];
    assert.equal(m.first_name, "Amina");
    assert.ok(list.body.counts.new >= 1);
    assert.ok((await admin.get("/admin/stats")).body.newMessages >= 1);

    let res = await admin.patch(`/admin/messages/${m.id}`, { assign_to_me: true });
    assert.equal(res.status, 200);
    assert.equal(res.body.assigned_to, admin.staff.id);
    assert.equal(res.body.status, "in_progress", "picking it up moves it on");

    res = await admin.patch(`/admin/messages/${m.id}`, { staff_note: "Demo booked for Monday", status: "done" });
    assert.equal(res.body.staff_note, "Demo booked for Monday");
    assert.equal(res.body.status, "done");

    res = await admin.patch(`/admin/messages/${m.id}`, { assign_to_me: false });
    assert.equal(res.body.assigned_to, null);
  });

  test("only super admins can delete", async () => {
    const body = form();
    await send(body);
    const { id } = await prisma.contactMessage.findFirst({ where: { email: body.email } });
    const support = await signedInStaff(server.base, "support");
    assert.equal((await support.get("/admin/messages")).status, 200, "support can read");
    assert.equal((await support.delete(`/admin/messages/${id}`)).status, 403);
    assert.equal((await admin.delete(`/admin/messages/${id}`)).status, 204);
    assert.equal(await prisma.contactMessage.count({ where: { id } }), 0);
  });
});
