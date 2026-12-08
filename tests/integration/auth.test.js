import { TEST_ADMIN } from "../setup.js";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../../src/config/db.js";
import { createApp } from "../../src/app.js";
import { User } from "../../src/models/user.model.js";
import { ensureAdmin } from "../../src/services/user.service.js";

const app = createApp();
const LOGIN = "/api/v1/auth/login";

/** Pull "name=value" pairs out of Set-Cookie headers. */
const cookiesFrom = (res) => (res.headers["set-cookie"] ?? []).map((c) => c.split(";")[0]);

describe("auth", () => {
  before(async () => {
    await connectDB();
    await mongoose.connection.dropDatabase();
    await ensureAdmin(TEST_ADMIN);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  test("admin can log in and receives tokens", async () => {
    const res = await request(app).post(LOGIN).send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, TEST_ADMIN.email);
    assert.equal(res.body.data.user.role, "admin");
    assert.equal(res.body.data.user.password, undefined);
    assert.ok(res.body.data.accessToken);

    const raw = res.headers["set-cookie"].join("\n");
    assert.match(raw, /access_token=.*HttpOnly/);
    assert.match(raw, /refresh_token=.*Path=\/api\/v1\/auth.*HttpOnly/);
  });

  test("email is case-insensitive", async () => {
    const res = await request(app).post(LOGIN).send({ email: "ADMIN123@gmail.com", password: TEST_ADMIN.password });
    assert.equal(res.status, 200);
  });

  test("wrong password and unknown email give the same 401", async () => {
    const wrong = await request(app).post(LOGIN).send({ email: TEST_ADMIN.email, password: "nope" });
    const unknown = await request(app).post(LOGIN).send({ email: "ghost@gmail.com", password: "nope" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.body.message, unknown.body.message);
  });

  test("invalid body returns 400 with field errors", async () => {
    const res = await request(app).post(LOGIN).send({ email: "not-an-email" });
    assert.equal(res.status, 400);
    const fields = res.body.errors.map((e) => e.field).sort();
    assert.deepEqual(fields, ["email", "password"]);
  });

  test("/me requires a token and works with Bearer or cookie", async () => {
    assert.equal((await request(app).get("/api/v1/auth/me")).status, 401);
    assert.equal((await request(app).get("/api/v1/auth/me").set("Authorization", "Bearer junk")).status, 401);

    const login = await request(app).post(LOGIN).send(TEST_ADMIN);
    const bearer = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${login.body.data.accessToken}`);
    assert.equal(bearer.status, 200);
    assert.equal(bearer.body.data.user.email, TEST_ADMIN.email);

    const cookie = await request(app).get("/api/v1/auth/me").set("Cookie", cookiesFrom(login));
    assert.equal(cookie.status, 200);
  });

  test("refresh rotates tokens; logout revokes the refresh token", async () => {
    const login = await request(app).post(LOGIN).send(TEST_ADMIN);
    const cookies = cookiesFrom(login);

    const refreshed = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookies);
    assert.equal(refreshed.status, 200);
    assert.ok(refreshed.body.data.accessToken);

    const logout = await request(app).post("/api/v1/auth/logout").set("Cookie", cookies);
    assert.equal(logout.status, 200);

    const reuse = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookies);
    assert.equal(reuse.status, 401);
  });

  test("disabled accounts cannot log in", async () => {
    await User.updateOne({ email: TEST_ADMIN.email }, { isActive: false });
    const res = await request(app).post(LOGIN).send(TEST_ADMIN);
    assert.equal(res.status, 403);
    await User.updateOne({ email: TEST_ADMIN.email }, { isActive: true });
  });

  test("ensureAdmin is idempotent and stores a hashed password", async () => {
    await ensureAdmin(TEST_ADMIN);
    assert.equal(await User.countDocuments({ email: TEST_ADMIN.email }), 1);
    const stored = await User.findOne({ email: TEST_ADMIN.email }).select("+password");
    assert.notEqual(stored.password, TEST_ADMIN.password);
    assert.match(stored.password, /^\$2[aby]\$12\$/);
  });

  test("unknown routes return 404 JSON; health reports db status", async () => {
    const res = await request(app).get("/api/v1/nope");
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);

    const health = await request(app).get("/api/v1/health");
    assert.equal(health.status, 200);
    assert.equal(health.body.data.db, "connected");
  });
});
