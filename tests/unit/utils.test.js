import "../setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../../src/utils/ApiError.js";
import { durationToMs, signAccessToken, verifyAccessToken } from "../../src/utils/generateToken.js";
import { loginSchema } from "../../src/validators/auth.validator.js";

test("ApiError helpers set status codes", () => {
  assert.equal(ApiError.unauthorized().statusCode, 401);
  assert.equal(ApiError.badRequest("x", [{ message: "y" }]).errors.length, 1);
});

test("durationToMs parses jwt-style durations", () => {
  assert.equal(durationToMs("15m"), 900_000);
  assert.equal(durationToMs("7d"), 604_800_000);
  assert.equal(durationToMs("30"), 30_000);
  assert.throws(() => durationToMs("soon"));
});

test("access tokens round-trip", () => {
  const token = signAccessToken({ _id: "abc", role: "admin" });
  const payload = verifyAccessToken(token);
  assert.equal(payload.sub, "abc");
  assert.equal(payload.role, "admin");
});

test("loginSchema normalises email and rejects bad input", () => {
  const ok = loginSchema.parse({ email: "  Admin123@Gmail.com ", password: "x" });
  assert.equal(ok.email, "admin123@gmail.com");
  assert.equal(loginSchema.safeParse({ email: "nope", password: "x" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "a@b.co" }).success, false);
});
