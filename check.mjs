import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const b = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  let mode = "online";
  await p.route("**/live", async (r) => {
    if (mode === "online") return r.continue();
    return r.fulfill({
      json:
        mode === "offline"
          ? { error: true }
          : {
              time: Date.now() / 1000 - 140,
              trains: [
                {
                  line: "C",
                  lat: 50.08,
                  lon: 14.43,
                  time: Date.now() / 1000 - 140,
                },
              ],
            },
    });
  });
  await p.route("**/app.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body:
        fs.readFileSync("public/app.js", "utf8") +
        `
window.diagnostics={poll,find(l){return hits.find(([x,y,r,o])=>o.trip&&o.line===l&&!o.extension&&pick(x,y)===o)?.slice(0,2)},report(){return [feed.trains.length,trains.length,document.querySelector('#state').textContent]}}
`,
    }),
  );
  await p.goto("http://127.0.0.1:" + (process.env.PORT || 4188) + "/");
  await p.waitForFunction(
    () =>
      window.diagnostics &&
      document.querySelector("#state").textContent.includes("Live"),
  );
  await p.waitForTimeout(2000);
  console.log(await p.evaluate(() => diagnostics.report()));
  await p.screenshot({ path: "/tmp/overview.jpg" });
  for (let l of ["A", "C"]) {
    await p.click("#" + l);
    await p.waitForTimeout(400);
    const xy = await p.evaluate((l) => diagnostics.find(l), l);
    if (!xy) {
      console.log("No suitable train for ride test", l);
      continue;
    }
    await p.mouse.click(...xy);
    await p.click("aside .action", { timeout: 5000 });
    await p.waitForTimeout(1400);
    console.log(await p.locator("aside").innerText());
    await p.screenshot({ path: "/tmp/ride" + l + ".jpg" });
    await p.click("#free");
  }
  await p.click("#layers");
  await p.selectOption("#stations", "CBudějovická");
  assert.match(await p.locator("aside").innerText(), /estimated/);
  for (mode of ["stale", "offline"]) {
    await p.evaluate(() => diagnostics.poll());
    console.log(await p.locator("#notice").innerText());
    assert.equal(await p.locator("#all b").innerText(), "0");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
