import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  for (const width of [1440, 390]) {
    const p = await b.newPage({
      viewport: { width, height: width === 390 ? 844 : 960 },
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e);
      errors.push(e);
    });
    p.on("request", (r) => assert(r.url().startsWith("file:")));
    p.setDefaultTimeout(2600);
    await p.goto(pathToFileURL(process.cwd() + "/index.html").href);
    const click = (id) => p.click("#" + id);
    const shot = async (id) => {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.mouse.move(0, 0);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await p.screenshot({
        path: id + (width === 390 ? "-mobile" : "-desktop") + ".png",
        fullPage: true,
      });
    };
    await shot("project");
    await click("edit");
    await click("example");
    assert.equal(await p.inputValue("#titleText"), "Community Walk: Sunday");
    await shot("editor");
    await click("cancel");
    await shot("discard");
    await click("stay");
    await p.focus("textarea");
    assert.equal(await p.locator(".selected").getAttribute("data-key"), "body");
    await click("save");
    await shot("compare");
    assert.match(await p.innerText("#left"), /Saturday/);
    assert.match(await p.innerText("#right"), /Sunday/);
    assert.match(await p.innerText("#saved"), /Fresh approval/);
    await click("nextPage");
    if (width === 390) {
      await click("tabLive");
      await click("tabDraft");
      assert.match(await p.innerText("#page"), /2 of 2/);
    }
    await click("return");
    await click("edit");
    await p.fill("#titleText", "Discard me");
    await click("leave");
    await click("discard");
    assert.match(await p.innerText("#draftThumb"), /Sunday/);
    await p.selectOption("#scenario", "upload");
    assert(!(await p.locator("#edit").isVisible()));
    await shot("uploaded");
    await click("replace");
    await click("discard");
    assert.match(await p.innerText("#saved"), /Fresh approval/);
    assert.deepEqual(errors, []);
    console.log("PASS", width);
  }
} finally {
  await b.close();
}
