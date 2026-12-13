import { chromium } from "playwright-core";
import { randomBytes } from "node:crypto";
import { readFileSync as read, copyFileSync } from "node:fs";
import { spawn, execFileSync as run } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
process.env.PERMARO_TEST = "1";
delete process.env.PERMARO_HTTPS_HOST;
const origin = "http://127.0.0.1:8766",
  password = randomBytes(22).toString("hex");
const py = ".venv/bin/python";
assert.equal(process.env.PERMARO_TEST, "1");
run("./run.sh", ["check"]);
const shell = (code, input = "") =>
  run(
    py,
    ["manage.py", "shell", "-c", "from releases.models import *; " + code],
    { input },
  );
shell(
  "import sys; password=sys.stdin.read(); [User.objects.create_user(name,password=password) for name in ['owner','peer','other','pub'] if not User.objects.filter(username=name).exists()]; [u.set_password(password) or u.save() for u in User.objects.filter(username__in=['owner','peer','other','pub'])]",
  password,
);
let proc, browser;
async function start() {
  proc = spawn(py, ["manage.py", "serve"], { stdio: "inherit" });
  for (let i = 0; i < 80; i++) {
    await sleep(100);
    if (proc.exitCode !== null) throw Error("Server failed");
    if (await fetch(origin + "/login/").catch(() => null)) return;
  }
  throw Error("No server");
}
async function stop() {
  if (proc?.exitCode === null) {
    proc.kill();
    await once(proc, "exit");
  }
}
const btn = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function capture(page, name) {
  const original = page.viewportSize();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 960 : 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " fits " + width,
    );
    if (await page.locator(".draft").count()) {
      const live = await page.locator(".live").boundingBox();
      const draft = await page.locator(".draft").boundingBox();
      assert(live.y + live.height <= draft.y);
    }
    await page.screenshot({
      path:
        ".local/" + name + (width === 390 ? "-mobile" : "-desktop") + ".png",
    });
  }
  await page.setViewportSize(original);
}
async function login(name) {
  const page = await browser.newPage({
    viewport: { width: 1150, height: 820 },
  });
  page.setDefaultTimeout(4500);
  await page.goto(origin + "/login/");
  if (name === "owner") {
    await capture(page, "signin");
    await page.locator("[name=username]").focus();
    await page.keyboard.press("Tab");
    assert(
      await page
        .locator("[name=password]")
        .evaluate(
          (el) =>
            el.matches(":focus-visible") &&
            getComputedStyle(el).outlineStyle !== "none",
        ),
    );
  }
  await page.fill("[name=username]", name);
  await page.fill("[name=password]", password);
  await btn(page, "Sign in");
  await page.waitForURL(origin + "/");
  return page;
}
const first = read("samples/walk-1.pdf"),
  second = read("samples/walk-2.pdf");
async function review(page, expected) {
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    btn(page, "Download for review"),
  ]);
  assert.deepEqual(read(await d.path()), expected);
}
try {
  shell(
    "from django.db import connection; connection.cursor().execute('DROP TRIGGER IF EXISTS test_failure')",
  );
  await start();
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: [
      "--disable-background-networking",
      "--disable-sync",
      "--no-first-run",
    ],
    downloadsPath: process.cwd() + "/.local/tmp",
  });
  const a = await login("owner"),
    b = await login("peer"),
    outsider = await login("other"),
    pub = await login("pub");
  assert.notEqual(a.context(), b.context());
  const create = async (page) => {
    await page.fill("[name=name]", "Community walk");
    await btn(page, "Create project");
    await page.waitForURL(/\/p\/\d+\/$/);
    return page.url();
  };
  const url = await create(a),
    id = Number(url.split("/").at(-2)),
    link = await a.locator(".live code").textContent();
  const otherUrl = await create(outsider);
  assert.equal((await outsider.request.get(url)).status(), 404);
  assert.equal((await a.request.get(otherUrl)).status(), 404);
  assert.equal((await fetch(url, { redirect: "manual" })).status, 302);
  assert.equal((await fetch(link)).status, 404);
  const post = async (page, action, fields = {}) => {
    const form = await page
      .locator("form:has([name=epoch])")
      .first()
      .evaluate((f) => Object.fromEntries(new FormData(f)));
    delete form.pdf;
    return page.request.post(url + action + "/", {
      form: { ...form, ...fields },
      headers: { Origin: origin },
    });
  };
  assert.equal((await post(outsider, "review")).status(), 404);
  assert.equal((await post(outsider, "publish")).status(), 404);
  assert.equal((await a.request.post(url + "rule/")).status(), 403);
  console.log(
    "PASS login, CSRF, two-project isolation, anonymous controls and unpublished link",
  );
  for (const [name, role] of [
    ["peer", "reviewer"],
    ["pub", "publisher"],
  ]) {
    await btn(a, "Project menu");
    await btn(a, "Settings");
    await a.getByText("Team access").click();
    await a.fill("[name=username]", name);
    await a.selectOption("select", role);
    await btn(a, "Update access");
  }
  async function upload(buffer, name = "walk.pdf") {
    if (await a.getByText("Replace private draft").count())
      await a.getByText("Replace private draft").click();
    await a.setInputFiles("input[name=pdf]", {
      name,
      mimeType: "application/pdf",
      buffer,
    });
    await btn(a, "Upload PDF");
  }
  const status = async (page, text) =>
    assert.match(
      await page.locator("[role=status]").innerText(),
      new RegExp(text),
    );
  const live = async (expected) => {
    const r = await fetch(link);
    assert.equal(r.status, 200);
    assert.match(r.headers.get("content-disposition"), /^attachment/);
    assert.match(r.headers.get("cache-control"), /no-store/);
    assert.equal(r.headers.get("content-type"), "application/octet-stream");
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), expected);
  };
  await upload(Buffer.from("%PDF-fake%%EOF"));
  await status(a, "Blocked");
  await upload(Buffer.alloc(10485761));
  await status(a, "exceeds");
  await upload(first);
  await status(a, "Uploaded");
  await btn(a, "Approve v1");
  await status(a, "Download this version");
  await review(a, first);
  await btn(a, "Approve v1");
  await status(a, "Approved");
  assert.equal((await fetch(link)).status, 404);
  await btn(a, "Publish v1");
  await status(a, "Published");
  await live(first);
  console.log(
    "PASS invalid and oversize uploads, review prerequisite, self-approval, separate publication, exact anonymous v1",
  );
  await upload(second);
  await btn(a, "Publish v2");
  await status(a, "needs approval");
  await status(a, "v1 stayed live");
  await capture(a, "blocked");
  await a.goto(origin + "/");
  await capture(a, "projects");
  assert(await a.locator('a[href="/p/' + id + '/"]').isVisible());
  await a.locator('a[href="/p/' + id + '/"]').click();
  await a.locator(".hash summary").focus();
  await a.keyboard.press("Enter");
  assert.match(await a.locator(".hash code").innerText(), /^[a-f0-9]{64}$/);
  await a.keyboard.press("Enter");
  assert.equal(await a.locator(".hash code").isVisible(), false);
  // Check the exact value without overwriting the Mac clipboard.
  await a.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copiedText = text;
        },
      },
    }),
  );
  await a.bringToFront();
  await btn(a, "Copy link");
  await a.getByRole("button", { name: "Copied" }).waitFor();
  assert.equal(await a.evaluate(() => window.copiedText), link);
  console.log(
    "PASS copy link, keyboard focus and fingerprint disclosure, blocked live version",
  );
  await live(first);
  await review(a, second);
  await btn(a, "Approve v2");
  await status(a, "Approved");
  const mutate = (code) =>
    shell(
      "v=Version.objects.get(project_id=" +
        id +
        ",number=2); " +
        code +
        "; v.save()",
    );
  mutate("v.data=open('samples/walk-1.pdf','rb').read()");
  await btn(a, "Publish v2");
  await status(a, "changed since upload");
  await live(first);
  mutate(
    "v.data=open('samples/walk-2.pdf','rb').read(); v.signature=bytes(64)",
  );
  await btn(a, "Publish v2");
  await status(a, "signature");
  await live(first);
  console.log(
    "PASS unapproved, byte-swapped and invalid-signature v2 each preserve exact live v1",
  );
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await btn(a, "Require a different reviewer");
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await btn(a, "Allow self-approval");
  await btn(a, "Approve v2");
  await status(a, "Download this version");
  await review(a, second);
  await btn(a, "Approve v2");
  await status(a, "Approved");
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await btn(a, "Require a different reviewer");
  await btn(a, "Publish v2");
  await status(a, "needs approval");
  await status(a, "v1 stayed live");
  await live(first);
  await review(a, second);
  assert.match(
    await (await post(a, "approve")).text(),
    /uploader cannot approve/,
  );
  await b.goto(url);
  await pub.goto(url);
  for (const [p, action] of [
    [b, "rule"],
    [b, "publish"],
    [pub, "review"],
    [b, "team"],
    [pub, "approve"],
    [b, "upload"],
  ])
    assert.match(await (await post(p, action)).text(), /role cannot perform/);
  assert.equal(
    await b
      .locator(
        'form[action="publish/"],form[action="rule/"],form[action="upload/"]',
      )
      .count(),
    0,
  );
  await capture(b, "review");
  await review(b, second);
  await btn(b, "Approve v2");
  await status(b, "Approved");
  assert.match(
    await b.locator(".draft").innerText(),
    /A publisher needs to publish v2/,
  );
  await capture(b, "approved");
  await a.goto(url);
  await capture(a, "dashboard");
  assert(await a.getByRole("button", { name: "Publish v2" }).isVisible());
  console.log(
    "PASS separate owner/reviewer screens, approved handoff and mobile live-first order",
  );
  await live(first);
  console.log(
    "PASS owner-only rule changes, invalidation, owner self-approval block, role enforcement and independent approval",
  );
  await stop();
  await start();
  await live(first);
  await pub.goto(url);
  assert.match(
    await pub.locator(".entry").first().innerText(),
    /peer · approve v2/,
  );
  const snapshot = run(py, ["backup.py"], { encoding: "utf8" }).trim();
  await stop();
  shell(
    "Review.objects.all().delete(); Event.objects.all().delete(); Project.objects.update(live=0)",
  );
  copyFileSync(snapshot, ".local/test/beta.sqlite3");
  await start();
  await live(first);
  await pub.goto(url);
  assert.match(
    await pub.locator(".entry").first().innerText(),
    /peer · approve v2/,
  );
  console.log("PASS recovery of database snapshot with retained key files");
  const sql = (stmt) =>
    shell(
      "from django.db import connection; connection.cursor().execute(" +
        JSON.stringify(stmt) +
        ")",
    );
  sql(
    "CREATE TRIGGER test_failure BEFORE INSERT ON releases_event WHEN NEW.action='publish' BEGIN SELECT RAISE(ABORT,'test'); END",
  );
  try {
    const result = await post(pub, "publish", {
      digest: await pub.locator(".file + details code").textContent(),
    });
    assert.equal(result.status(), 500);
    await live(first);
  } finally {
    sql("DROP TRIGGER test_failure");
  }
  console.log("PASS failed history insert rolls back live switch");
  await btn(pub, "Publish v2");
  await status(pub, "Published");
  await live(second);
  await a.goto(url);
  await upload(first);

  await a.setViewportSize({ width: 375, height: 812 });
  assert(
    await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await upload(second);
  assert.match(
    await (await post(b, "review", { version: "3", digest: "x" })).text(),
    /rule or version changed/,
  );
  await live(second);
  assert.equal((await fetch(link + "1/")).status, 404);
  const anon = await browser.newPage();
  await anon.goto(origin + "/login/");
  const token = await anon.locator("[name=csrfmiddlewaretoken]").inputValue();
  const denied = await anon.request.post(url + "review/", {
    form: { csrfmiddlewaretoken: token },
    headers: { Origin: origin },
    maxRedirects: 0,
  });
  assert.equal(denied.status(), 302);
  assert.match(denied.headers()["location"], /^\/login\//);
  await b.goto(url);
  await review(b, second);
  await btn(b, "Approve v4");
  await pub.goto(url);
  const both = await Promise.all([post(pub, "publish"), post(pub, "publish")]);
  assert(both.every((r) => r.ok()));
  await pub.goto(url);
  const entries = await pub.locator(".entry").allInnerTexts();
  assert.equal(
    entries.filter((e) => e.includes("publish v4") && e.includes("Published"))
      .length,
    1,
  );
  assert.equal(
    entries.filter((e) => e.includes("publish v4") && e.includes("Blocked"))
      .length,
    1,
  );
  await live(second);
  console.log(
    "PASS anonymous draft denied, simultaneous publication requests serialized",
  );
  console.log(
    "PASS restart with pending approval, live bytes and history, publisher switch, mobile width, stale draft, no public archive",
  );
} finally {
  await browser?.close();
  await stop();
}
