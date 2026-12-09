import "../setup.js";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { env } from "../../src/config/env.js";
import { revalidateSite } from "../../src/services/siteRevalidate.service.js";

const received = [];
let status = 200;
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    received.push({ secret: req.headers["x-revalidate-secret"], body: JSON.parse(body) });
    res.writeHead(status).end("{}");
  });
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/api/cms/revalidate`;

after(() => {
  env.revalidate.url = undefined;
  env.revalidate.secret = undefined;
  server.close();
});

test("does nothing when revalidation is not configured", async () => {
  env.revalidate.url = undefined;
  env.revalidate.secret = undefined;
  assert.equal(await revalidateSite("/about"), false);
  assert.equal(received.length, 0);
});

test("sends the path and secret to the website", async () => {
  env.revalidate.url = url;
  env.revalidate.secret = "a-long-test-secret-value";
  assert.equal(await revalidateSite("/about"), true);
  assert.deepEqual(received.at(-1), { secret: "a-long-test-secret-value", body: { path: "/about" } });
});

test("a refused or unreachable website never throws", async () => {
  status = 403;
  assert.equal(await revalidateSite("/about"), false);
  env.revalidate.url = "http://127.0.0.1:1/unreachable";
  assert.equal(await revalidateSite("/about"), false);
});
