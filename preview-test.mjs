import { chromium } from "playwright-core";
import { randomBytes } from "node:crypto";
import { readFileSync as read } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const origin = "http://127.0.0.1:8766";
const env = { ...process.env, PERMARO_TEST: "1", PERMARO_HTTPS_HOST: "" };
const pass = randomBytes(24).toString("hex");
const shell = (code, input = "") =>
  execFileSync(
    ".venv/bin/python",
    ["manage.py", "shell", "-c", "from releases.models import *; " + code],
    { env, input },
  );
execFileSync("./run.sh", ["check"], { env });
shell(
  `import sys;pw=sys.stdin.read()
for name in ['sam','kim','jules','tay']:
 user,_=User.objects.get_or_create(username=name);user.set_password(pw);user.save()`,
  pass,
);
let browser;
const proc = spawn(".venv/bin/python", ["manage.py", "serve"], {
  env,
  stdio: "inherit",
});
const one = read("samples/field-guide-v1.pdf"),
  two = read("samples/field-guide-v2.pdf");
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function login(name) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(9000);
  await p.goto(origin + "/login/");
  await p.fill("[name=username]", name);
  await p.fill("[name=password]", pass);
  await click(p, "Sign in");
  await p.waitForURL(origin + "/");
  return p;
}
const img = async (p, selector) =>
  p.locator(selector + " img").waitFor({ state: "visible" });
const src = async (p, side) =>
  origin +
  (await p
    .locator('.thumbnail[data-side="' + side + '"]')
    .getAttribute("data-preview"));
async function png(p, url) {
  const response = await p.request.get(url);
  assert.equal(response.status(), 200);
  assert.equal(response.headers()["content-type"], "image/png");
  assert.match(response.headers()["cache-control"], /no-store/);
  assert.equal(response.headers()["x-content-type-options"], "nosniff");
  const data = await response.body();
  assert.equal(data.subarray(1, 4).toString(), "PNG");
  return data;
}
async function touchScroll(a) {
  await a.bringToFront();
  const frame = a.locator("#reader .thumbnail");
  const session = await a.context().newCDPSession(a);
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  const swipe = async () => {
    const r = await frame.boundingBox();
    const x = r.x + 90,
      y = r.y + 165;
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let i = 1; i <= 8; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y - i * 16 }],
      });
      await a.waitForTimeout(24);
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await a.waitForTimeout(460);
  };
  await swipe();
  assert(await frame.evaluate((e) => e.scrollTop > 0));
  await frame.evaluate((e) => (e.scrollTop = e.scrollHeight));
  await a.waitForTimeout(400);
  const start = await a.evaluate(() => scrollY);
  await swipe();
  await swipe();
  assert((await a.evaluate(() => scrollY)) > start);
  await session.detach();
  console.log("PASS touch swipe within frame and page handoff at bottom");
}
async function download(p, expected) {
  const [d] = await Promise.all([
    p.waitForEvent("download"),
    click(p, "Download for review"),
  ]);
  assert.deepEqual(read(await d.path()), expected);
}
try {
  for (let i = 0; i < 80; i++) {
    await sleep(100);
    assert.equal(proc.exitCode, null);
    if (await fetch(origin + "/login/").catch(() => null)) break;
  }
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    downloadsPath: process.cwd() + "/.local/tmp",
  });
  const a = await login("sam"),
    b = await login("kim"),
    pub = await login("jules"),
    other = await login("tay");
  const errors = [];
  a.on("pageerror", (e) => errors.push(e.message));
  const brandSize = (page) =>
    page
      .locator("nav .brand")
      .evaluate((el) => [
        el.offsetWidth,
        el.offsetHeight,
        getComputedStyle(el).fontSize,
        el.querySelector("svg").getBoundingClientRect().width,
      ]);
  const projectsBrand = await brandSize(a);
  await a.fill("[name=name]", "Community walk");
  await click(a, "Create project");
  await a.waitForURL(/\/p\/\d+\/$/);
  const url = a.url();
  const link = await a.locator("#permalink").innerText();
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    storageState: await a.context().storageState(),
  });
  async function capture(state, version) {
    await phone.goto(a.url());
    for (const page of [a, phone]) {
      const mobile = page === phone;
      await page.evaluate(() => scrollTo(0, 0));
      if (version) {
        await img(page, ".live .thumbnail");
        assert.equal(
          await page.locator(".live .badge").innerText(),
          "v" + version,
        );
        assert.equal(
          await page
            .locator(".live img")
            .getAttribute("alt")
            .then((t) => t.startsWith("Live v" + version + ",")),
          true,
        );
        assert.equal(await page.locator(".details time").count(), 2);
      } else await page.getByText("Nothing live yet").waitFor();
      if (await page.locator(".draft .thumbnail").count())
        await img(page, ".draft .thumbnail");
      assert.equal(await page.locator("#permalink").textContent(), link);
      assert.equal(
        await page.locator("nav .brand").getAttribute("href"),
        "/overview/",
      );
      assert(await page.locator("nav .identity").isVisible());
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const [live, draft, details] = await Promise.all(
        [".live", ".draft", ".details"].map((sel) =>
          page.locator(sel).boundingBox(),
        ),
      );
      assert(live.y + live.height <= draft.y);
      assert(
        mobile
          ? draft.y + draft.height <= details.y
          : draft.width > details.width && draft.x + draft.width <= details.x,
      );
      await page.screenshot({
        path:
          ".local/viewer-" + state + (mobile ? "-mobile" : "-desktop") + ".png",
        fullPage: true,
      });
    }
    console.log("PASS desktop and mobile", state);
  }
  await phone.goto(origin + "/");
  const mobileBrand = await brandSize(phone);
  await capture("empty", 0);
  const demoURL = origin + "/design/quick-edit/";
  assert.equal((await fetch(demoURL, { redirect: "manual" })).status, 302);
  for (const page of [a, phone]) {
    assert.equal(await page.locator(".crumb .quick-demo").count(), 0);
    const demo = await browser.newPage({
      viewport: page.viewportSize(),
      storageState: await page.context().storageState(),
      isMobile: page === phone,
      hasTouch: page === phone,
    });
    demo.setDefaultTimeout(8000);
    await demo.goto(url);
    await click(demo, "Project menu");
    await demo.locator("#drawer-home .quick-demo").click();
    await demo.getByText("Open the sample editor").click();
    await demo.waitForURL(demoURL + "#editor");
    await demo.locator("#titleText").waitFor();
    await demo.screenshot({
      path: ".local/quick-" + (page === a ? "desktop" : "mobile") + ".png",
      fullPage: true,
    });
    await demo.click("#example");
    await demo.click("#save");
    await demo.locator("#saved").waitFor();
    assert.match(await demo.innerText("#saved"), /Fresh approval/);
    assert.equal(
      await demo.evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((e) => e.name.includes("/p/")).length,
      ),
      0,
    );
    await demo.click(".brand svg");
    await demo.waitForURL(origin + "/overview/");
    await demo.locator(".hero").waitFor();
    await demo.goto(demoURL);
    await demo.selectOption("#scenario", "upload");
    await demo.locator("a.brand").click({ position: { x: 65, y: 12 } });
    await demo.waitForURL(origin + "/overview/");
    await demo.goto(demoURL);
    await demo.click(".crumb a");
    await demo.waitForURL(origin + "/");
    console.log("PASS Quick Edit logo, wordmark and Projects breadcrumb");
    await demo.close();
    assert.equal(await page.locator("#permalink").textContent(), link);
  }
  console.log(
    "PASS sample editor runs separately on desktop and mobile, absent from project actions",
  );
  await a.bringToFront();
  assert.deepEqual(await brandSize(phone), mobileBrand);
  assert.deepEqual(await brandSize(a), projectsBrand);
  const team = async (name, role) => {
    await click(a, "Project menu");
    await click(a, "Settings");
    await a.getByText("Team access").click();
    await a.fill("[name=username]", name);
    await a.selectOption("select", role);
    await click(a, "Update access");
  };
  await team("kim", "reviewer");
  await team("jules", "publisher");
  async function upload(buffer) {
    if (await a.locator(".replace").count())
      await a.locator(".replace summary").click();
    await a.setInputFiles("input[name=pdf]", {
      name: "walk-guide.pdf",
      mimeType: "application/pdf",
      buffer,
    });
    await click(a, "Upload PDF");
    await img(a, ".draft .thumbnail");
  }
  await upload(one);
  const initial = await src(a, "draft");
  assert.equal(await a.locator("#compare").count(), 0);
  await click(a, "Approve v1");
  assert.match(
    await a.locator("[role=status]").innerText(),
    /Download this version/,
  );
  await download(a, one);
  await click(a, "Approve v1");
  await click(a, "Publish v1");
  await img(a, ".live .thumbnail");
  assert.equal(await a.locator(".draft input[type=file]").count(), 1);
  assert.equal((await a.request.get(initial)).status(), 404);
  const first = await src(a, "live"),
    liveBytes = await png(a, first);
  await capture("no-draft", 1);
  await a.bringToFront();
  const settings = a.locator("#settings-panel");
  const closedViewer = await a.locator(".live").boundingBox();
  await a.mouse.move(20, 490);
  await settings.waitFor();
  await settings.hover();
  await sleep(250);
  for (const width of [1440, 900, 1024, 1280, 1628, 1440]) {
    await a.setViewportSize({ width, height: 1000 });
    await sleep(240);
    const drawer = await settings.boundingBox();
    for (const selector of [
      "header nav",
      ".crumb",
      ".live",
      ".release-grid",
      ".records",
    ]) {
      const box = await a.locator(selector).boundingBox();
      assert(
        box.x >= drawer.x + drawer.width && box.x + box.width <= width,
        selector + " at " + width,
      );
    }
    assert(
      await a.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 1628)
      await a.screenshot({ path: ".local/sidebar-shift.png" });
  }
  await a.screenshot({ path: ".local/sidebar-desktop.png" });
  await a.mouse.move(620, 450);
  await settings.waitFor({ state: "hidden" });
  await sleep(240);
  assert.deepEqual(await a.locator(".live").boundingBox(), closedViewer);
  console.log(
    "PASS sidebar reserves space at five desktop widths and restores the viewer on exit",
  );
  await a.locator("#settings-tab").focus();
  await a.keyboard.press("Enter");
  await settings.waitFor();
  const beforeMenu = a.url();
  for (const id of ["analytics", "templates", "schedule", "rules"]) {
    await a.locator('[data-section="' + id + '"]').click();
    assert(await a.locator("#" + id).isVisible());
    assert.equal(a.url(), beforeMenu);
    await a.screenshot({ path: ".local/sidebar-" + id + ".png" });
    await a.keyboard.press("Enter");
    assert(await a.locator("#drawer-home").isVisible());
  }
  await a.keyboard.press("Escape");
  assert(await settings.isHidden());
  await phone.locator("#settings-tab").tap();
  await phone.locator("#settings-panel").waitFor();
  await sleep(350);
  await phone.screenshot({ path: ".local/sidebar-mobile.png" });
  await phone.touchscreen.tap(381, 410);
  assert(await phone.locator("#settings-panel").isHidden());
  await phone.locator("#settings-tab").tap();
  await phone.locator("#close-settings").tap();
  console.log(
    "PASS consistent brand, Settings hover, keyboard, Escape and tap",
  );
  await touchScroll(phone);
  await phone.evaluate(() => scrollTo(0, 0));
  await phone.locator("#expand").tap();
  const full = phone.locator("#expanded .thumbnail");
  assert((await full.boundingBox()).height > 760);
  async function fits(page) {
    const frame = page.locator("#expanded .thumbnail");
    assert(
      await frame.evaluate(
        (el) =>
          el.scrollHeight <= el.clientHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1 &&
          el.scrollTop === 0,
      ),
    );
    assert.equal(await page.locator("#scale").innerText(), "100%");
  }
  await fits(phone);
  await sleep(350);
  await phone.screenshot({ path: ".local/fit-mobile.png" });
  await phone.locator("#larger").tap();
  assert(await full.evaluate((el) => el.scrollWidth > el.clientWidth));
  await phone.locator("#forward-page").tap();
  await phone.locator('#reader img[alt*="page 2"]').waitFor();
  await phone.screenshot({ path: ".local/viewer-expanded-mobile.png" });
  await phone.locator("#expand").tap();
  await phone.locator('#viewer-slot img[alt*="page 2"]').waitFor();
  console.log("PASS mobile expansion, zoom, paging, and return");

  const frame = a.locator("#reader .thumbnail");
  await a.bringToFront();
  const fraction = await frame.evaluate(
    (el) => el.clientHeight / el.querySelector("img").height,
  );
  assert(fraction > 0.4 && fraction < 0.65, String(fraction));
  await frame.focus();
  await a.keyboard.press("ArrowDown");
  await a.waitForFunction(
    () => document.querySelector("#reader .thumbnail").scrollTop > 0,
  );
  await a.keyboard.press("Tab");
  assert(!(await frame.evaluate((el) => el === document.activeElement)));
  await a.waitForTimeout(400);
  await a.evaluate(() => scrollTo(0, 0));
  await frame.hover();
  await a.mouse.wheel(0, 180);
  await a.waitForFunction(
    () => document.querySelector("#reader .thumbnail").scrollTop >= 150,
  );
  await frame.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await a.waitForTimeout(300);
  const before = await a.evaluate(() => scrollY);
  await a.mouse.wheel(0, 220);
  await a.waitForFunction((y) => scrollY > y, before);
  await click(a, "Next live page");
  await a.locator('#reader img[alt*="page 2"]').waitFor();
  await click(a, "Zoom in");
  assert.equal(await a.locator("#scale").innerText(), "125%");
  await click(a, "Expand");
  await img(a, "#expanded");
  await fits(a);
  await click(a, "Previous live page");
  await a.locator('#reader img[alt*="page 1"]').waitFor();
  await fits(a);
  await a.screenshot({ path: ".local/fit-desktop.png" });
  await click(a, "Next live page");
  await a.locator('#reader img[alt*="page 2"]').waitFor();
  await fits(a);
  console.log(
    "PASS expanded single full page at phone and desktop sizes, including after compact zoom",
  );
  await a.keyboard.press("Escape");
  await img(a, "#viewer-slot");
  await click(a, "Reset zoom");
  await click(a, "Previous live page");
  await a.locator('#reader img[alt*="page 1"]').waitFor();
  console.log("PASS keyboard, wheel handoff, live paging, zoom and expand");
  await upload(two);
  await capture("review", 1);
  const draft = await src(a, "draft"),
    draftBytes = await png(a, draft);
  assert.notDeepEqual(liveBytes, draftBytes);
  assert.deepEqual(await png(a, first), liveBytes);
  assert.deepEqual(Buffer.from(await (await fetch(link)).arrayBuffer()), one);
  console.log(
    "PASS page 1 previews differ, download and live image unchanged, preview does not count as review, no draft upload preserved",
  );
  assert.equal((await fetch(draft)).status, 401);
  assert.equal((await other.request.get(draft)).status(), 404);
  assert.equal((await pub.request.get(draft)).status(), 404);
  assert.deepEqual(await png(b, draft), draftBytes);
  assert.equal(
    (await a.request.get(draft.replace("/draft/", "/live/"))).status(),
    404,
  );
  assert.equal(
    (
      await a.request.get(
        draft.replace(/\/[0-9a-f]{64}\//, "/" + "0".repeat(64) + "/"),
      )
    ).status(),
    404,
  );
  await pub.goto(url);
  assert.equal(await pub.locator(".draft .thumbnail,#compare").count(), 0);
  await img(pub, ".live .thumbnail");
  await team("kim", "publisher");
  assert.equal((await b.request.get(draft)).status(), 404);
  await team("kim", "reviewer");
  console.log(
    "PASS anonymous, nonmember, publisher, revoked reviewer, forged role and digest denied",
  );
  await a.goto(url);
  await img(a, ".live .thumbnail");
  await img(a, ".draft .thumbnail");
  await a.screenshot({ path: ".local/cards-desktop.png" });
  await click(a, "Compare with live");
  const left = ".sheets [data-side=live]",
    right = ".sheets [data-side=draft]";
  await img(a, left);
  await img(a, right);
  assert.equal(await a.locator("#page-total").innerText(), "of 3");
  assert.equal(
    (await a.locator(left).boundingBox()).width,
    (await a.locator(right).boundingBox()).width,
  );
  await a.screenshot({ path: ".local/compare-desktop.png" });
  await click(a, "Next page");
  await a.locator(left + ' img[alt*="page 2"]').waitFor();
  await a.locator(right + ' img[alt*="page 2"]').waitFor();
  await click(a, "Next page");
  await a.getByText("No matching page", { exact: true }).waitFor();
  await img(a, right);
  await a.screenshot({ path: ".local/compare-missing.png" });
  await a.locator("#page-number").fill("1");
  await a.locator("#page-number").press("Enter");
  await img(a, left);
  await img(a, right);
  await a.keyboard.press("Escape");
  await a.setViewportSize({ width: 390, height: 844 });
  await a.evaluate(() => scrollTo(0, 0));
  await a.screenshot({ path: ".local/cards-mobile.png", fullPage: true });
  await click(a, "Compare with live");
  await img(a, left);
  await a.locator("#page-total").getByText("of 3").waitFor();
  await a.screenshot({ path: ".local/compare-mobile-live.png" });
  await click(a, "Draft · v2");
  await img(a, right);
  await a.screenshot({ path: ".local/compare-mobile-draft.png" });
  await click(a, "Next page");
  await a.locator(right + ' img[alt*="page 2"]').waitFor();
  await click(a, "Live · v1");
  await a.locator(left + ' img[alt*="page 2"]').waitFor();
  assert.equal(await a.locator("#page-number").inputValue(), "2");
  assert(
    await a
      .locator("#comparison")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await click(a, "Close comparison");
  console.log(
    "PASS synchronized pages 1–3, shorter side, direct page entry, Escape and mobile side switch",
  );
  await a.setViewportSize({ width: 1440, height: 1000 });
  await click(a, "Approve v2");
  assert.match(
    await a.locator("[role=status]").innerText(),
    /Download this version/,
  );
  await click(a, "Publish v2");
  assert.match(await a.locator("[role=status]").innerText(), /needs approval/);
  assert.deepEqual(await png(a, first), liveBytes);
  await capture("blocked", 1);
  await upload(one);
  assert.equal((await a.request.get(draft)).status(), 404);
  const replacement = await src(a, "draft");
  assert.deepEqual(await png(a, replacement), liveBytes);
  await upload(two);
  const finalDraft = await src(a, "draft");
  assert.notEqual(finalDraft, draft);
  assert.equal((await a.request.get(replacement)).status(), 404);
  assert.deepEqual(await png(a, finalDraft), draftBytes);
  console.log(
    "PASS blocked publish leaves live image unchanged, superseded and same-byte version URLs rejected",
  );
  await b.route("**/preview/draft/**", (route) =>
    route.fulfill({ status: 503 }),
  );
  await b.goto(url);
  await b
    .locator(".draft")
    .getByText(/Preview unavailable/)
    .waitFor();
  await download(b, two);
  await b.unroute("**/preview/draft/**");
  await click(b, "Approve v4");
  await a.goto(url);
  assert.deepEqual(await png(a, first), liveBytes);
  await capture("approved", 1);
  await click(a, "Publish v4");
  await capture("published", 4);
  await img(a, ".live .thumbnail");
  assert.equal((await a.request.get(finalDraft)).status(), 404);
  assert.equal((await a.request.get(first)).status(), 404);
  const latest = await src(a, "live");
  assert.notEqual(latest, finalDraft);
  assert.deepEqual(await png(a, latest), draftBytes);
  assert.deepEqual(Buffer.from(await (await fetch(link)).arrayBuffer()), two);
  assert.equal(await a.locator("iframe,object,embed").count(), 0);
  // Deliberately exceed the renderer's page dimension limit with a tiny, valid PDF.
  const huge = execFileSync(
    ".venv/bin/python",
    [
      "-c",
      `import pikepdf as q,sys
pdf=q.new()
page=pdf.add_blank_page()
page.MediaBox=[0,0,100001,800]
pdf.save(sys.stdout.buffer)`,
    ],
    { env },
  );
  await a.setInputFiles("input[name=pdf]", {
    name: "oversized-page.pdf",
    mimeType: "application/pdf",
    buffer: huge,
  });
  await click(a, "Upload PDF");
  await a
    .locator(".draft")
    .getByText(/Preview unavailable/)
    .waitFor();
  assert.equal((await a.request.get(await src(a, "draft"))).status(), 503);
  await download(a, huge);
  assert.deepEqual(await png(a, latest), draftBytes);
  console.log(
    "PASS resource-limited renderer rejects oversize page and authorized download still works",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS error fallback and download, approval leaves live unchanged, verified publication alone updates live PNG and PDF",
  );
} finally {
  await browser?.close();
  if (proc.exitCode === null) {
    proc.kill();
    await once(proc, "exit");
  }
}
