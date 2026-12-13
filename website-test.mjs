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
import { mkdirSync, writeFileSync, cpSync } from "node:fs";
import { resolve } from "node:path";
const external = [];
async function session(user) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(6500);
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin + "/")) return route.continue();
    external.push(url);
    return route.abort();
  });
  if (user) {
    await page.goto(origin + "/login/");
    await page.fill("[name=username]", user);
    await page.fill("[name=password]", password);
    await btn(page, "Sign in");
    await page.waitForURL(origin + "/");
  }
  return page;
}
const sat = "Community Walk: Saturday",
  sun = "Community Walk: Sunday";
const cream = "rgb(255, 246, 230)",
  mint = "rgb(201, 239, 223)";
async function check(frame, text, bg = cream) {
  const heading = frame.locator("h1");
  await heading.waitFor();
  assert.equal(await heading.innerText(), text);
  assert.equal(
    await frame
      .locator("body")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    bg,
  );
  assert.equal(
    await frame.locator("img[src]").evaluate(async (img) => {
      await img.decode();
      return img.naturalWidth;
    }),
    1200,
  );
}
try {
  await start();
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  });
  const a = await session("owner");
  const live = a.frameLocator(".live .web-view iframe"),
    draft = a.frameLocator(".draft .web-view iframe");
  async function create() {
    await a.goto(origin + "/");
    await a.check("[value=website]");
    await a.fill("[name=name]", "City trails");
    await btn(a, "Create project");
    await a.waitForURL(/\/p\/\d+\/$/);
    return a.innerText("#permalink");
  }
  const action = async (label) => {
    await Promise.all([a.waitForNavigation(), btn(a, label)]);
    const status = await a.innerText(".notice");
    return status;
  };
  const upload = async (dir) => {
    if (await a.locator(".replace").count()) await a.click(".replace summary");
    await a.setInputFiles("[name=site]", resolve(dir));
    return action("Upload website");
  };
  async function approve(n) {
    assert.match(await action("Mark as reviewed"), /Reviewed/);
    assert.match(await action("Approve v" + n), /Approved/);
  }
  async function publish(n) {
    assert.match(await action("Publish v" + n), /Published/);
    assert.equal(await a.innerText(".live .badge"), "v" + n);
  }
  async function publicCheck(link, text, bg) {
    assert.equal(await a.innerText("#permalink"), link);
    const page = await session();
    const res = await page.goto(link);
    assert.equal(res.status(), 200);
    assert.match(res.headers()["content-security-policy"], /sandbox/);
    await check(page, text, bg);
    if (text === sun) await page.screenshot({ path: ".local/web-public.png" });
    await page.click("a");
    await page.getByText("The orchard loop").waitFor();
    await page.close();
  }
  const link = await create();
  assert.equal((await fetch(link)).status, 404);
  const tmp = ".local/tmp/site-" + randomBytes(4).toString("hex");
  mkdirSync(tmp);
  writeFileSync(tmp + "/style.css", "body{}");
  assert.match(await upload(tmp), /Missing index.html/);
  writeFileSync(tmp + "/main.js", "void 0");
  assert.match(await upload(tmp), /Unsupported file/);
  assert.match(await upload("samples/website-v1"), /Uploaded/);
  await check(draft, sat);
  await a.selectOption("select[aria-label='Draft page']", {
    label: "route.html",
  });
  await draft.getByText("The orchard loop").waitFor();
  await a.selectOption("select[aria-label='Draft page']", {
    label: "index.html",
  });
  await check(draft, sat);
  const frameURL = origin + (await a.getAttribute(".draft iframe", "src"));
  assert.equal((await fetch(frameURL)).status, 401);
  const outsider = await session("other");
  assert.equal((await outsider.request.get(frameURL)).status(), 404);
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await a.getByText("Team access").click();
  await a.fill("[name=username]", "pub");
  await a.selectOption("[name=role]", "publisher");
  await action("Update access");
  const pub = await session("pub");
  assert.equal((await pub.request.get(frameURL)).status(), 404);
  assert.match(await a.innerText(".bundle"), /assets\/hills.png/);
  assert.match(await action("Approve v1"), /Mark|mark/);
  await approve(1);
  await publish(1);
  assert.equal((await a.request.get(frameURL)).status(), 404);
  await check(live, sat);
  await publicCheck(link, sat);
  console.log(
    "PASS invalid folders, nested assets, review prerequisite, private access and Saturday v1",
  );
  await pub.goto(a.url());
  assert.equal(await pub.locator(".source-editor").count(), 0);
  const postEdit = async (client, action, extra = {}) => {
    const fields = await a
      .locator(".source-editor form")
      .evaluate((form) => Object.fromEntries(new FormData(form)));
    fields.csrfmiddlewaretoken = await client
      .locator("[name=csrfmiddlewaretoken]")
      .first()
      .inputValue();
    return client.request.post(
      origin + new URL(a.url()).pathname + action + "/",
      { form: { ...fields, ...extra } },
    );
  };
  assert.equal((await postEdit(pub, "site-preview")).status(), 400);
  assert.match(
    await (await postEdit(pub, "save-site")).text(),
    /role cannot perform/,
  );
  await a.getByText("Edit website", { exact: true }).click();
  const source = a.locator("#site-source");
  await source.fill((await source.inputValue()).replace(sat, sun));
  await btn(a, "Preview changes");
  await a.frameLocator("[name=source-preview]").getByText(sun).waitFor();
  await a.locator(".source-editor").scrollIntoViewIfNeeded();
  await a.screenshot({ path: ".local/web-editor.png" });
  const stale = await a
    .locator(".source-editor form")
    .evaluate((form) => Object.fromEntries(new FormData(form)));
  assert.match(await action("Save as private draft"), /Uploaded/);
  const projectId = Number(a.url().split("/")[4]);
  shell(`from releases import websites as web
p=Project.objects.get(pk=${projectId})
v=p.version_set.get(number=2)
live=web.unpack(p.published,p.checksum)
draft=web.unpack(v.data,v.digest)
assert not v.signature and not v.reviewer_id
live["index.html"]=live["index.html"].replace(b"Community Walk: Saturday",b"Community Walk: Sunday")
assert live==draft`);
  const both = async () => {
    await check(draft, sun);
    await check(live, sat);
    await publicCheck(link, sat);
  };
  await both();
  assert.match(
    await (await postEdit(a, "save-site", stale)).text(),
    /rule or version changed/,
  );
  assert.match(
    await (await postEdit(a, "save-site")).text(),
    /Confirm replacement/,
  );
  await both();
  assert.match(await action("Publish v2"), /needs approval.*v1 stayed live/s);
  await both();
  await approve(2);
  await both();
  await a.setViewportSize({ width: 1320, height: 1780 });
  await a.evaluate(() => scrollTo(0, 0));
  await check(draft, sun);
  await sleep(300);
  await a.screenshot({ path: ".local/web-approved.png" });
  await a.setViewportSize({ width: 390, height: 844 });
  await a.locator(".draft .web-view").scrollIntoViewIfNeeded();
  await check(draft, sun);
  await sleep(250);
  await a.screenshot({ path: ".local/web-approved-mobile.png" });
  await a.evaluate(() => scrollTo(0, 0));
  await a.setViewportSize({ width: 1440, height: 1000 });
  console.log(
    "PASS Sunday draft, Saturday live viewer + fresh anonymous tab after save, blocked publish and approval",
  );
  await publish(2);
  await check(live, sun);
  await publicCheck(link, sun);
  await a.screenshot({ path: ".local/web-published.png" });
  console.log(
    "PASS Sunday v2 in rendered live viewer without reload and same link in a fresh tab",
  );
  const cssLink = await create();
  await upload("samples/website-v1");
  await approve(1);
  await publish(1);
  await upload("samples/website-v2");
  await approve(2);
  await check(draft, sat, mint);
  const id = Number(a.url().split("/")[4]);
  const variations = [
    "files['extra.css']=b'body{}'",
    "del files['route.html']",
    "files['other.html']=files.pop('route.html')",
  ];
  for (const variation of variations) {
    shell(`from releases import websites as web
v=Version.objects.get(project_id=${id},number=2)
files=web.unpack(v.data,v.digest)
${variation}
v.data=web.pack(files)
v.save(update_fields=["data"])`);
    assert.match(await action("Publish v2"), /files changed.*v1 stayed live/s);
    await check(live, sat);
    shell(`from releases import websites as web
from pathlib import Path
v=Version.objects.get(project_id=${id},number=2)
root=Path("samples/website-v2")
v.data=web.pack({p.relative_to(root).as_posix():p.read_bytes() for p in root.rglob("*") if p.is_file()})
assert web.digest(v.data)==v.digest
v.save(update_fields=["data"])`);
  }
  console.log("PASS added, removed and renamed files each block publication");
  const mutate = (mode) =>
    shell(`from releases import websites as web
v=Version.objects.get(project_id=${id},number=2)
files=web.unpack(v.data,web.digest(v.data))
files["style.css"]=open("samples/website-v2/style.css","rb").read()+${mode ? 'b"body{color:red}"' : 'b""'}
v.data=web.pack(files)
v.save(update_fields=["data"])`);
  mutate(true);
  assert.match(await action("Publish v2"), /files changed.*v1 stayed live/s);
  await check(live, sat);
  await publicCheck(cssLink, sat);
  mutate(false);
  await publish(2);
  await check(live, sat, mint);
  await publicCheck(cssLink, sat, mint);
  console.log(
    "PASS CSS-only tamper blocked, cream v1 unchanged, exact restore publishes mint v2 at same link",
  );
  const fixture = tmp + "-static";
  cpSync("samples/website-v1", fixture, { recursive: true });
  writeFileSync(
    fixture + "/index.html",
    read(fixture + "/index.html", "utf8") +
      '<script>document.querySelector("h1").textContent="ran"</script><link rel="stylesheet" href="https://example.invalid/b.css"><img src="https://example.invalid/test"><style>body{background-image:url(https://example.invalid/x)}</style>',
  );
  writeFileSync(
    fixture + "/assets/theme.css",
    "img[src]{background-image:url(../assets/hills.png)}",
  );
  writeFileSync(
    fixture + "/index.html",
    '<link rel="stylesheet" href="assets/theme.css">' +
      read(fixture + "/index.html", "utf8"),
  );
  await upload(fixture);
  assert.match(
    await draft
      .locator("img[src]")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /data:image\/png/,
  );
  await a.setViewportSize({ width: 390, height: 844 });
  assert.equal(await draft.locator("h1").innerText(), sat);
  assert.equal(await draft.locator("script").count(), 0);
  assert.equal(
    await a.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await a.locator(".draft .web-view").scrollIntoViewIfNeeded();
  await sleep(250);
  await a.screenshot({ path: ".local/web-mobile.png" });
  assert.deepEqual(external, []);
  console.log(
    "PASS mobile fit, nested CSS image, no scripts or external requests",
  );
  await a.setViewportSize({ width: 1440, height: 1000 });
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await a.getByText("Team access").click();
  await a.fill("[name=username]", "peer");
  await a.selectOption("[name=role]", "reviewer");
  await action("Update access");
  await approve(3);
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await action("Require a different reviewer");
  assert.match(await action("Publish v3"), /needs approval/);
  assert.equal(await a.locator(".approve-action").count(), 0);
  const peer = await session("peer");
  await peer.goto(a.url());
  assert.equal(await peer.locator(".source-editor").count(), 0);
  assert.match(
    await (await postEdit(peer, "save-site")).text(),
    /role cannot perform/,
  );
  await peer.frameLocator(".draft iframe").locator("h1").waitFor();
  await btn(peer, "Mark as reviewed");
  await btn(peer, "Approve v3");
  await peer.locator(".draft.signed").waitFor();
  await a.goto(origin + "/p/" + id + "/");
  await publish(3);
  await check(live, sat);
  assert.deepEqual(external, []);
  console.log(
    "PASS rule change clears approval, independent reviewer can approve but cannot edit, owner publishes",
  );

  // Delete only fixtures created here in the test database.
  const disposable = await create();
  const projectURL = a.url();
  const removeURL = projectURL + "delete/";
  const details = async (page, url = projectURL) => {
    await page.goto(origin + "/");
    const more = page.locator('.project-entry').filter({has:page.locator('a[href="'+new URL(url).pathname+'"]')}).locator('.more-project');
    await more.focus();
    await page.keyboard.press("Enter");
    await page.locator('.entry-preview:not([hidden])').waitFor();
  };
  await upload("samples/website-v1");
  await btn(a, "Project menu");
  await btn(a, "Settings");
  await a.getByText("Team access").click();
  await a.fill("[name=username]", "pub");
  await a.selectOption("[name=role]", "publisher");
  await action("Update access");
  await details(pub);
  assert.equal(await pub.locator(".entry-preview iframe,.delete-project").count(),0);
  await details(a);
  const preview = a.frameLocator(".entry-preview iframe");
  await check(preview, sat);
  const rev = await a.inputValue(".delete-project [name=revision]");
  const remove = async (page,confirm) => (await page.request.post(removeURL,{form:{
    csrfmiddlewaretoken:await page.locator("[name=csrfmiddlewaretoken]").first().inputValue(),
    revision:rev,confirm
  }})).status();
  assert.equal((await a.request.get(removeURL)).status(),405);
  assert.equal(await remove(pub,"City trails"),403);
  assert.equal(await remove(a,"wrong"),400);
  await a.click(".entry-preview .cta");
  await a.waitForURL(projectURL);
  await approve(1);
  await publish(1);
  assert.equal(await remove(a,"City trails"),409);
  await a.mouse.move(100,80);
  await a.goto(origin + "/");
  const row = a.locator('a.row[href="'+new URL(projectURL).pathname+'"]');
  await row.hover();
  await check(preview,sat);
  await a.locator(".entry-preview iframe").hover();
  await a.mouse.move(100,80);
  await a.locator(".entry-preview iframe").waitFor({state:"detached"});
  await row.hover();
  await check(preview,sat);
  await a.screenshot({animations:"disabled",path:".local/details-web.png"});
  await a.click(".card-danger summary");
  await btn(a,"Cancel");
  assert.equal((await fetch(disposable)).status,200);
  await a.click(".card-danger summary");
  await a.fill("[name=confirm]","City trails");
  await btn(a,"Delete permanently");
  await a.waitForURL(origin+"/");
  assert.equal((await fetch(disposable)).status,404);
  assert.equal((await a.request.get(projectURL)).status(),404);
  console.log("PASS website details, unpublished access, keyboard, owner-only deletion, wrong name, stale state, cancel and retired link");
  await a.fill("[name=name]","Sample guide");
  await btn(a,"Create project");
  await a.waitForURL(/\/p\/\d+\/$/);
  const pdfURL = a.url();
  await a.setInputFiles("[name=pdf]",resolve("samples/field-guide-v1.pdf"));
  await action("Upload PDF");
  await a.setViewportSize({width:390,height:820});
  await details(a,pdfURL);
  await a.locator(".entry-preview img").evaluate(img=>img.decode());
  assert(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await a.screenshot({animations:"disabled",path:".local/details-pdf-mobile.png"});
  await a.keyboard.press("Escape");
  await a.locator(".entry-preview:not([hidden])").waitFor({state:"hidden"});
  console.log("PASS mobile private PDF image and Escape");
} finally {
  await browser?.close();
  await stop();
}
