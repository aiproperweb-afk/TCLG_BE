import "../setup.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { createApp } from "../../src/app.js";

const app = createApp();

const preflight = (origin) =>
  request(app)
    .options("/api/v1/auth/login")
    .set("Origin", origin)
    .set("Access-Control-Request-Method", "POST")
    .set("Access-Control-Request-Headers", "content-type,x-csrf-protection");

test("the official website origins always pass CORS", async () => {
  for (const origin of ["https://tclgindia.com", "https://www.tclgindia.com"]) {
    const res = await preflight(origin);
    assert.equal(res.headers["access-control-allow-origin"], origin);
    assert.equal(res.headers["access-control-allow-credentials"], "true");
  }
});

test("unknown origins are not allowed", async () => {
  const res = await preflight("https://evil.example");
  assert.equal(res.headers["access-control-allow-origin"], undefined);
});
