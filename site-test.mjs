import { chromium } from "playwright-core";
import { readFileSync as read } from "node:fs";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
const origin = "http://127.0.0.1:8766";
const env = { ...process.env, PERMARO_TEST: "1", PERMARO_HTTPS_HOST: "" };
const username = "alex-" + randomBytes(3).toString("hex");
const password = randomBytes(24).toString("hex");
const demosOnly = process.argv.includes("--demos-only");
if (!demosOnly) execFileSync("./run.sh", ["check"], { env });
if (!demosOnly)
  execFileSync(
    ".venv/bin/python",
    [
      "manage.py",
      "shell",
      "-c",
      "import json,sys; from django.contrib.auth.models import User; User.objects.create_user(**json.load(sys.stdin))",
    ],
    { env, input: JSON.stringify({ username, password }) },
  );
const server = spawn(".venv/bin/python", ["manage.py", "serve"], {
  env,
  stdio: "inherit",
});
let browser;
try {
  for (let i = 0; i < 80; i++) {
    await sleep(100);
    assert.equal(server.exitCode, null);
    if (await fetch(origin + "/overview/").catch(() => null)) break;
  }
  browser = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    downloadsPath: process.cwd() + "/.local/tmp",
  });
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  const fit = async (width, height) => {
    await p.setViewportSize({ width, height });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      p.url() + " overflow at " + width,
    );
  };
  await p.goto(origin + "/");
  assert(await p.evaluate(() => document.getAnimations().length > 0));
  assert(await p.locator(".lead .cta").isVisible());
  await p.locator(".lead .cta").focus();
  await p.keyboard.press("Enter");
  await p.waitForURL("**/#demo");
  await p.waitForFunction(
    () =>
      Math.abs(
        document.querySelector("#demo").getBoundingClientRect().top - 10,
      ) < 2,
  );
  console.log("PASS keyboard action and scrolling during the intro");
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const [route, name] of [
    ["/", "homepage"],
    ["/about/", "about"],
    ["/login/", "login"],
    ["/not-found/", "error"],
  ]) {
    await p.goto(origin + route);
    for (const width of [320, 360, 390, 768, 821, 1024, 1440]) {
      await fit(width, width < 500 ? 844 : 900);
      assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
      if (width === 390 || width === 1440) {
        const file =
          ".local/" + name + (width === 390 ? "-mobile" : "-desktop");
        if (route === "/") {
          const preview = p.locator(".release-tour");
          assert.equal(
            await preview.locator("button,a,input,select,textarea").count(),
            0,
          );
          assert.match(await preview.innerText(), /Approved v2/);
          assert.equal(await preview.locator("article").count(), 4);
          assert.match(await preview.innerText(), /assets\/hills.png/);
          assert.equal(
            await preview
              .locator(".approval-scene strong")
              .allTextContents()
              .then((x) => x.join(",")),
            "Saturday,Sunday",
          );
          await preview.screenshot({ path: file + "-preview.png" });
          await p.evaluate(() => scrollTo(0, 0));
          await p.screenshot({ path: file + "-full.png", fullPage: true });
        }
        await p.screenshot({ path: file + ".png" });
      }
    }
  }
  console.log(
    "PASS reduced motion and four layouts at seven widths, four-step HTML product tour",
  );
  const key = async (sel) => {
    await p.locator(sel).focus();
    await p.keyboard.press("Enter");
  };
  const downloads = [];
  p.on("download", file => downloads.push(file.suggestedFilename()));
  const previewFlyer = async (day) => {
    assert.equal(
      await p.locator("#live-title").textContent(),
      "Community Walk: " + day,
    );
    const link = "#demo .sampleLink";
    assert.equal(
      (await p.locator(link).textContent()).trim(),
      "/community-walk.pdf ↗",
    );
    await key(link);
    assert((await p.innerText("#sample-flyer")).includes(day));
    await p.keyboard.press("Escape");
  };
  const forbidden = [];
  await p.route("**/p/**", (route) => {
    forbidden.push(route.request().url());
    return route.abort();
  });
  assert.equal(
    (await fetch(origin + "/quick-edit/", { redirect: "manual" })).status,
    302,
  );
  for (const width of [390, 1440]) {
    await p.goto(origin + "/overview/");
    await fit(width, 900);
    assert.equal(await p.locator(".walkthrough").count(), 0);
    const pdf = "#pdf-trial",
      web = "#website-trial";
    const pdfBox = await p.locator(pdf).boundingBox(),
      webBox = await p.locator(web).boundingBox();
    assert(
      width > 900
        ? pdfBox.x + pdfBox.width <= webBox.x
        : pdfBox.y + pdfBox.height <= webBox.y,
    );
    const checkPDF = async (selector, version) => {
      await key(pdf + selector);
      const pages = p.locator(".sample-reader[open] img");
      assert.equal(await pages.count(),version+1);
      for(let i=0;i<=version;i++) {
        assert.equal(await pages.nth(i).getAttribute("src"),"/design/guides/v"+version+"-"+(i+1)+".png");
        await pages.nth(i).evaluate(img=>img.decode());
      }
      await p.keyboard.press("Escape");
      assert.deepEqual(downloads, []);
    };
    const checkSite = async (day) => {
      await key(web + " .sampleLink");
      assert.equal(await p.innerText(".trial-site strong"), day);
      await p.keyboard.press("Escape");
    };
    const advance = async (id, state) => {
      await key(id + " .advance");
      assert.equal(await p.getAttribute(id, "data-state"), state);
    };
    await checkPDF(" .sampleLink", 1);
    await checkSite("Saturday");
    await advance(pdf, "staged");
    await key(pdf + " .compare-sample");
    await p
      .locator(".trial-compare")
      .screenshot({ path: ".local/sample-compare-" + width + ".png" });
    await key(pdf + " .following");
    await key(pdf + " .following");
    assert(await p.getByText("No matching page").isVisible());
    await key(pdf + " .previous");
    assert(await p.getByText("No matching page").isHidden());
    await p.keyboard.press("Escape");
    await p.locator(web + " select").focus();
    await p.keyboard.type("su");
    assert.equal(await p.innerText(web + " .team-side strong"), "Sunday");
    await advance(web, "staged");
    for (const id of [pdf, web]) {
      await advance(id, "blocked");
      assert.match(await p.innerText(id + " .verdict"), /Saturday stayed live/);
    }
    await checkPDF(" .sampleLink", 1);
    await checkSite("Saturday");
    await key(web + " .reset");
    assert.equal(await p.getAttribute(pdf, "data-state"), "blocked");
    await advance(web, "edited");
    await advance(web, "staged");
    await advance(web, "blocked");
    await checkPDF(" .advance", 2);
    await advance(web, "reviewed");
    for (const id of [pdf, web]) {
      await advance(id, "approved");
      assert.match(
        await p.innerText(id + " .verdict"),
        /Sunday is still private/,
      );
    }
    await checkPDF(" .sampleLink", 1);
    await checkSite("Saturday");
    await p
      .locator("#demo")
      .screenshot({ path: ".local/both-approved-" + width + ".png" });
    for (const id of [pdf, web]) await advance(id, "published");
    await checkPDF(" .sampleLink", 2);
    await checkSite("Sunday");
    await key(pdf + " .reset");
    assert.equal(await p.getAttribute(web, "data-state"), "published");
    await checkPDF(" .sampleLink", 1);
    await checkSite("Sunday");
    await key(web + " .reset");
    await checkSite("Saturday");
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
    await key(".answers details:first-child summary");
    assert(await p.locator(".answers details:first-child p").isVisible());
  }
  assert.deepEqual(downloads, []);
  assert.deepEqual(forbidden, []);
  assert.deepEqual(errors, []);
  await p.unroute("**/p/**");
  console.log(
    "PASS both independent demos, keyboard comparison, blocked publish, approval, publication, in-page PDF previews and isolated resets",
  );
  await p.emulateMedia({reducedMotion:"no-preference"});
  for (const el of await p.locator(".trial, .tour-step").all()) {
    await el.hover();
    await sleep(260);
    assert(await el.evaluate(node => {
      const targets = node.matches(".trial") ? [node] : [...node.children];
      return targets.every(target => Number(getComputedStyle(target).scale) > 1);
    }));
  }
  await p.emulateMedia({reducedMotion:"reduce"});
  assert(await p.locator(".tour-step:last-child .step-copy").evaluate(el => getComputedStyle(el).scale === "none"));
  console.log("PASS hover zoom and reduced motion");
  await key("nav .cta");
  await p.waitForURL("**/login/");
  if (!demosOnly) {
    const checkViews = async (name) => {
      for (const width of [320, 390, 768, 1280]) {
        await fit(width, width < 500 ? 880 : 900);
        if (width === 390 || width === 1280)
          await p.screenshot({
            path:
              ".local/" +
              name +
              (width === 390 ? "-mobile" : "-desktop") +
              ".png",
          });
      }
    };
    await p.fill("[name=username]", username);
    await p.fill("[name=password]", "incorrect");
    await key(".credentials button");
    await p.locator(".errorlist").first().waitFor();
    await checkViews("invalid-login");
    await p.fill("[name=password]", password);
    await key(".credentials button");
    await p.waitForURL(origin + "/");
    assert(await p.locator(".empty").isVisible());
    await checkViews("empty");
    for (const width of [390, 1440]) {
      await p.goto(origin + "/");
      await key(".samples-entry .quick-demo");
      await p.waitForURL(origin + "/quick-edit/");
      await fit(width, 900);

      const shot = (name) =>
        p
          .locator("#demo")
          .screenshot({ path: ".local/tour-" + name + "-" + width + ".png" });
      const advance = async (label, state) => {
        assert.equal(await p.locator("#advance").innerText(), label);
        await key("#advance");
        assert.equal(
          await p.locator(".walkthrough").getAttribute("data-state"),
          state,
        );
      };
      const network = [];
      const track = (r) => {
        if (r.method() !== "GET" || /\/(p|d)\//.test(new URL(r.url()).pathname))
          network.push(r.url());
      };
      p.on("request", track);
      await shot("edit");
      assert(await p.locator("#advance").isDisabled());
      await previewFlyer("Saturday");
      await key("#example");
      await key("#cancel");
      await p.selectOption("#canvas select", "1");
      assert.match(await p.innerText("#canvas"), /Sunday/);
      await advance("Save as new draft", "saved");
      await previewFlyer("Saturday");
      await advance("Try publishing", "blocked");
      assert.match(await p.innerText("#tour-help"), /hasn’t been approved/);
      await shot("blocked");
      await previewFlyer("Saturday");
      await advance("Compare with live", "compare");
      if (width === 390) {
        await key('[data-show="live"]');
        assert(await p.locator("#original").isVisible());
        await key('[data-show="draft"]');
        assert(await p.locator("#canvas").isVisible());
      }
      assert.match(await p.textContent("#original"), /Saturday/);
      assert.match(await p.textContent("#canvas"), /Sunday/);
      await shot("compare");
      await advance("Review draft", "review");
      await advance("Approve v2", "approved");
      await shot("approved");
      await previewFlyer("Saturday");
      await advance("Publish v2", "published");
      assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
      await previewFlyer("Sunday");
      await shot("published");
      await key("#demo .reset");
      await previewFlyer("Saturday");
      assert(await p.locator("#advance").isDisabled());
      await key("#example");
      await key("#advance");
      await key("#advance");
      await key("#demo .reset");
      assert.equal(await p.inputValue("#canvas select"), "0");
      await previewFlyer("Saturday");
      p.off("request", track);
      assert.deepEqual(network, []);
      await fit(width, 900);
    }
    await p.emulateMedia({ reducedMotion: "no-preference" });
    await key("#example");
    for (let i = 0; i < 6; i++) await key("#advance");
    assert(
      await p
        .locator("#canvas .paper")
        .evaluate((el) => el.getAnimations().length > 0),
    );
    await previewFlyer("Sunday");
    assert.deepEqual(downloads, []);
  assert.deepEqual(forbidden, []);
    assert.deepEqual(errors, []);
    await p.unroute("**/p/**");
    console.log(
      "PASS continuous edit, save, block, compare, review, approve and publish, in-page previews, reset, keyboard, motion and no project calls",
    );
    await p.goto(origin + "/");
    await p.emulateMedia({ reducedMotion: "reduce" });
    async function menuCheck(project = false) {
      await key("#settings-tab");
      await p.locator("#settings-panel").waitFor();
      assert.equal(await p.locator("#rules").count(), 1);
      assert.equal(
        await p.locator("#rules form[action='rule/']").count(),
        project ? 1 : 0,
      );
      assert(await p.locator("#drawer-home a[href='/']").isVisible());
      assert(await p.locator(".drawer-account button").isVisible());
      await p.keyboard.press("Escape");
      assert(await p.locator("#settings-panel").isHidden());
    }
    await menuCheck();
    await fit(390, 844);
    await key("#settings-tab");
    await key('[data-section="rules"]');
    const photo = p.locator("#photo-file");
    await photo.setInputFiles("samples/walk-1.pdf");
    assert.match(await p.innerText("#photo-status"), /Choose a JPG/);
    const fixture = await p.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.getContext("2d").fillRect(0, 0, 300, 150);
      return canvas.toDataURL().split(",")[1];
    });
    const pic = {
      name: "portrait.png",
      mimeType: "image/png",
      buffer: Buffer.from(fixture, "base64"),
    };
    await photo.setInputFiles(pic);
    await p.locator("#cancel-photo").click();
    assert(await p.locator(".identity img").isHidden());
    await photo.setInputFiles(pic);
    await p.locator("#photo-confirm button[type=submit]").click();
    await p.getByText("Photo saved.").waitFor();
    await p.screenshot({ path: ".local/photo-mobile.png" });
    await p.reload();
    await p.locator(".identity img").waitFor();
    assert.equal(
      await p.locator(".identity img").evaluate((img) => img.naturalWidth),
      192,
    );
    await fit(1440, 960);
    for (const title of ["Trail map", "Volunteer guide", "Community walk"]) {
      if (title === "Trail map") {
        await p.locator('.types [value="pdf"]').focus();
        await p.keyboard.press("ArrowDown");
        assert(await p.locator('.types [value="website"]').isChecked());
      }
      await p.fill("[name=name]", title);
      await key(".creation button");
      await p.waitForURL(/\/p\/\d+\/$/);
      if (title === "Community walk") {
        await p.locator(".identity img").waitFor();
        await key("#settings-tab");
        await key('[data-section="rules"]');
        await p.screenshot({ path: ".local/photo-project.png" });
        await key("#remove-photo");
        await key("#photo-confirm button[type=submit]");
        await p.getByText("Photo removed.").waitFor();
        await p.reload();
        assert(await p.locator(".identity img").isHidden());
        console.log(
          "PASS photo validation, cancel, save, persistence across projects and removal",
        );
        await checkViews("unpublished");
        await menuCheck(true);
        const projectURL = p.url();
        assert.equal(await p.locator("nav form[action='/logout/']").count(), 0);
        await key(".return-projects");
        await p.waitForURL(origin + "/");
        await p.goto(projectURL);
        await p.emulateMedia({ reducedMotion: "no-preference" });
        await key("nav .brand");
        await p.waitForURL(origin + "/overview/");
        await p.locator("#dust circle").first().waitFor({ state: "attached" });
        assert(await p.evaluate(() => document.getAnimations().length > 0));
        await menuCheck();
        await p.goto(origin + "/about/");
        await menuCheck();
        await key("nav .brand");
        await p.waitForURL(origin + "/overview/");
        await p.emulateMedia({reducedMotion:"no-preference"});
  for (const el of await p.locator(".trial, .tour-step").all()) {
    await el.hover();
    await sleep(260);
    assert(await el.evaluate(node => {
      const targets = node.matches(".trial") ? [node] : [...node.children];
      return targets.every(target => Number(getComputedStyle(target).scale) > 1);
    }));
  }
  await p.emulateMedia({reducedMotion:"reduce"});
  assert(await p.locator(".tour-step:last-child .step-copy").evaluate(el => getComputedStyle(el).scale === "none"));
  console.log("PASS hover zoom and reduced motion");
  await key("nav .cta");
        await p.waitForURL(origin + "/");
        await p.goto(projectURL);
        await p.emulateMedia({ reducedMotion: "reduce" });
        console.log(
          "PASS shared sidebar, project-only approval rules, Back to projects and animated home while signed in",
        );
        await p.setInputFiles("input[name=pdf]", "samples/walk-1.pdf");
        await key(".draft button");
        await p.locator(".review-action").waitFor();
        const done = p.waitForEvent("download");
        await key(".review-action button");
        assert.deepEqual(
          read(await (await done).path()),
          read("samples/walk-1.pdf"),
        );
        await key(".approve-action button");
        await p.locator(".signed").waitFor();
        await key('form[action="publish/"] button');
        await p.locator(".live.active").waitFor();
      }
      await p.goto(origin + "/");
    }
    assert.match(await p.innerText(".directory"), /Static website/);
    assert.match(await p.innerText(".directory"), /PDF/);
    await checkViews("directory");
    await fit(390, 844);
    await key("#settings-tab");
    await key('[data-section="rules"]');
    await p.locator("#rules a").filter({ hasText: "Trail map" }).click();
    await p.locator("#rules form[action='rule/']").waitFor();
    assert.match(await p.innerText(".rule-project"), /Trail map/);
    await p.goto(origin + "/");
    await key(".jump");
    await p.waitForURL("**/#new");
    assert.equal(await p.locator("header form[action='/logout/']").count(), 0);
    await key("#settings-tab");
    await key("#settings-panel form[action='/logout/'] button");
    await p.waitForURL("**/login/");
    console.log(
      "PASS failed login, empty account, no live version, keyboard release, project shortcut and logout",
    );
    assert.deepEqual(errors, []);
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
}
