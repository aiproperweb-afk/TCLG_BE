import { TEST_ADMIN } from "../setup.js";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "../../src/config/db.js";
import { createApp } from "../../src/app.js";
import { ensureAdmin } from "../../src/services/user.service.js";
import { CmsAuditLog } from "../../src/models/cmsAuditLog.model.js";

const app = createApp();
const API = "/api/v1/cms";
const ORIGIN = "http://localhost:3000";

const PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010806000000" +
    "1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082",
  "hex",
);

const doc = (content, root = { props: { title: "Hello" } }) => ({ root, content, zones: {} });
const heading = (id, text = "Welcome") => ({ type: "Heading", props: { id, text, level: "1" } });

let cookies;
/** An authenticated agent-like helper: cookie + CSRF header + allowed origin. */
const as = (method, path) =>
  request(app)[method](`${API}${path}`).set("Cookie", cookies).set("Origin", ORIGIN).set("X-CSRF-Protection", "1");

describe("cms", () => {
  let home;

  before(async () => {
    await connectDB();
    await mongoose.connection.dropDatabase();
    await ensureAdmin(TEST_ADMIN);
    const login = await request(app).post("/api/v1/auth/login").send(TEST_ADMIN);
    cookies = login.headers["set-cookie"].map((c) => c.split(";")[0]);
  });

  after(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  test("admin endpoints require authentication and the CSRF header", async () => {
    assert.equal((await request(app).get(`${API}/admin/pages`)).status, 401);

    const noHeader = await request(app).post(`${API}/admin/pages`).set("Cookie", cookies).send({ title: "x", path: "/x" });
    assert.equal(noHeader.status, 403);

    const foreign = await request(app)
      .post(`${API}/admin/pages`)
      .set("Cookie", cookies)
      .set("Origin", "https://evil.example")
      .set("X-CSRF-Protection", "1")
      .send({ title: "x", path: "/x" });
    assert.equal(foreign.status, 403);
  });

  test("listing creates the built-in pages once", async () => {
    const first = await as("get", "/admin/pages");
    assert.equal(first.status, 200);
    const paths = first.body.data.pages.map((p) => p.path);
    assert.ok(paths.includes("/") && paths.includes("/services/sports") && paths.includes("/_global/footer"));
    home = first.body.data.pages.find((p) => p.path === "/");
    assert.equal(home.hasDraft, false);
    assert.equal(home.isPublished, false);

    const second = await as("get", "/admin/pages");
    assert.equal(second.body.data.pages.length, first.body.data.pages.length);
  });

  test("a draft never reaches the public endpoint", async () => {
    const saved = await as("put", `/admin/pages/${home.id}/draft`).send({ revision: home.revision, data: doc([heading("h1")]) });
    assert.equal(saved.status, 200);
    home = saved.body.data.page;
    {
      const res = await request(app).get(`${API}/public/pages?path=/`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.page, null);
    }
  });

  test("stale revisions are refused with 409", async () => {
    const stale = await as("put", `/admin/pages/${home.id}/draft`).send({ revision: home.revision - 1, data: doc([heading("h1")]) });
    assert.equal(stale.status, 409);
  });

  test("publishing makes the page public and records a version", async () => {
    const published = await as("post", `/admin/pages/${home.id}/publish`).send({ revision: home.revision });
    assert.equal(published.status, 200);
    home = published.body.data.page;
    assert.equal(home.draft, null);
    assert.equal(home.publishedVersion, 1);

    const live = await request(app).get(`${API}/public/pages?path=/`);
    assert.equal(live.status, 200);
    assert.equal(live.body.data.page.data.content[0].props.text, "Welcome");

    const versions = await as("get", `/admin/pages/${home.id}/versions`);
    assert.equal(versions.body.data.versions.length, 1);
    assert.ok(await CmsAuditLog.exists({ action: "page.publish" }));
  });

  test("PATCH also saves drafts, and the live page is unchanged until publish", async () => {
    const saved = await as("patch", `/admin/pages/${home.id}/draft`).send({ revision: home.revision, data: doc([heading("h1", "Changed")]) });
    assert.equal(saved.status, 200);
    home = saved.body.data.page;
    const live = await request(app).get(`${API}/public/pages?path=/`);
    assert.equal(live.body.data.page.data.content[0].props.text, "Welcome");
  });

  test("restoring a version and discarding drafts work", async () => {
    const restored = await as("post", `/admin/pages/${home.id}/versions/1/restore`).send({ revision: home.revision, publish: false });
    assert.equal(restored.status, 200);
    home = restored.body.data.page;
    assert.equal(home.draft.content[0].props.text, "Welcome");

    const discarded = await as("post", `/admin/pages/${home.id}/discard-draft`).send({ revision: home.revision });
    home = discarded.body.data.page;
    assert.equal(home.draft, null);
  });

  test("invalid documents are rejected with field paths", async () => {
    const cases = [
      doc([{ type: "Script", props: { id: "x" } }]),
      doc([{ type: "Heading", props: { id: "x", text: "a", onClick: "alert(1)" } }]),
      doc([{ type: "Button", props: { id: "b", label: "Go", href: "javascript:alert(1)" } }]),
      doc([{ type: "Button", props: { id: "b", label: "Go", href: " javascript:alert(1)" } }]),
      doc([{ type: "Image", props: { id: "i", src: "https://evil.example/x.png" } }]),
      doc([{ type: "Image", props: { id: "i", src: "/images/../../etc/passwd.png" } }]),
      doc([{ type: "Heading", props: { id: "s", text: "a", style: { desktop: { color: "red;background:url(x)" } } } }]),
      doc([heading("dup"), heading("dup")]),
      doc([{ type: "Section", props: { id: "s", content: [{ type: "SiteSection", props: { id: "x", section: "home.hero", content: {} } }] } }]),
      doc([{ type: "SiteSection", props: { id: "x", section: "home.hero", content: { cta: { href: "javascript:x" } } } }]),
      doc([{ type: "SiteSection", props: { id: "x", section: "home.hero", content: { __proto__x: 1, ["constructor"]: {} } } }]),
      doc([{ type: "Icon", props: { id: "i", name: "NotAnIcon" } }]),
    ];
    for (const data of cases) {
      const res = await as("put", `/admin/pages/${home.id}/draft`).send({ revision: home.revision, data });
      assert.equal(res.status, 400, JSON.stringify(data.content));
      assert.ok(res.body.errors?.length);
    }
  });

  test("rich text is sanitised before it is stored", async () => {
    const html =
      '<p style="text-align:center;color:red">Hi <strong>there</strong><script>alert(1)</script>' +
      '<img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a> <a href="/contact" target="_blank">ok</a></p>';
    const res = await as("put", `/admin/pages/${home.id}/draft`).send({
      revision: home.revision,
      data: doc([{ type: "RichText", props: { id: "r", text: html } }]),
    });
    assert.equal(res.status, 200);
    home = res.body.data.page;
    const stored = home.draft.content[0].props.text;
    assert.doesNotMatch(stored, /script|onerror|<img|javascript|color/i);
    assert.match(stored, /<strong>there<\/strong>/);
    assert.match(stored, /text-align:center/);
    assert.match(stored, /<a href="\/contact" target="_blank" rel="noopener noreferrer">ok<\/a>/);
  });

  test("custom pages: reserved paths refused, built-in pages cannot be deleted", async () => {
    assert.equal((await as("post", "/admin/pages").send({ title: "x", path: "/admin/x" })).status, 400);
    assert.equal((await as("post", "/admin/pages").send({ title: "x", path: "/services" })).status, 400);

    const created = await as("post", "/admin/pages").send({ title: "Spring offer", path: "/spring-offer" });
    assert.equal(created.status, 201);
    assert.equal((await as("post", "/admin/pages").send({ title: "Again", path: "/spring-offer" })).status, 409);

    const page = created.body.data.page;
    assert.equal((await as("delete", `/admin/pages/${page.id}`).send({ revision: page.revision })).status, 200);
    assert.equal((await as("delete", `/admin/pages/${home.id}`).send({ revision: home.revision })).status, 400);
  });

  test("media: real images only, referenced images cannot be deleted", async () => {
    const svg = await as("post", "/admin/media?name=x.svg").set("Content-Type", "image/svg+xml").send(Buffer.from("<svg/>"));
    assert.equal(svg.status, 400);

    const fake = await as("post", "/admin/media?name=x.png").set("Content-Type", "image/png").send(Buffer.from("not a png"));
    assert.equal(fake.status, 400);

    const up = await as("post", "/admin/media?name=..%2F..%2Fpixel.png").set("Content-Type", "image/png").send(PNG);
    assert.equal(up.status, 201);
    const media = up.body.data.media;
    assert.equal(media.name, "pixel.png");
    assert.equal(media.width, 1);
    assert.equal(media.ref, `media:${media.id}`);

    const file = await request(app).get(`${API}/public/media/${media.id}`);
    assert.equal(file.status, 200);
    assert.equal(file.headers["content-type"], "image/png");

    const saved = await as("put", `/admin/pages/${home.id}/draft`).send({
      revision: home.revision,
      data: doc([{ type: "Image", props: { id: "img", src: media.ref, alt: "Pixel" } }]),
    });
    assert.equal(saved.status, 200);
    home = saved.body.data.page;

    assert.equal((await as("delete", `/admin/media/${media.id}`)).status, 409);

    const missing = await as("put", `/admin/pages/${home.id}/draft`).send({
      revision: home.revision,
      data: doc([{ type: "Image", props: { id: "img", src: "media:aaaaaaaaaaaaaaaaaaaaaaaa" } }]),
    });
    assert.equal(missing.status, 400);
  });

  test("unpublishing takes the page offline and keeps its content as a draft", async () => {
    const res = await as("post", `/admin/pages/${home.id}/unpublish`).send({ revision: home.revision });
    assert.equal(res.status, 200);
    assert.ok(res.body.data.page.draft);
    {
      const res = await request(app).get(`${API}/public/pages?path=/`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.page, null);
    }
  });
});
