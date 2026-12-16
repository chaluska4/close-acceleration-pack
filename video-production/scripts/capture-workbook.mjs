// Screenshots the faithful workbook render (public/capture/workbook.html,
// produced by workbook_to_html.py from the real downloaded file) at the same
// 1440x810 @2x as the app captures, and records the highlighted rows' boxes.
import { chromium } from "playwright-core";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const OUT = process.env.CAPTURE_OUT ?? new URL("../public/capture/", import.meta.url).pathname;
const exe = process.env.CHROMIUM_PATH ?? ["1259", "1223", "1208", "1193"]
  .map((v) => join(homedir(), `Library/Caches/ms-playwright/chromium-${v}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`))
  .find(existsSync);

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 });
await page.goto("file://" + join(OUT, "workbook.html"));
await page.evaluate(() => document.fonts.ready);
const info = JSON.parse(readFileSync(join(OUT, "workbook.json"), "utf8"));
const bb = async (sel) => {
  const b = await page.locator(sel).first().boundingBox();
  return { x: b.x, y: b.y, w: b.width, h: b.height };
};
await page.screenshot({ path: join(OUT, "10-workbook.png") });
const manifest = JSON.parse(readFileSync(join(OUT, "manifest.json"), "utf8"));
manifest.shots["10-workbook"] = {
  file: "capture/10-workbook.png",
  rects: { oiRow: await bb(`tr[data-row='${info.oiRow}']`), mkRow: await bb(`tr[data-row='${info.mkRow}']`), fx: await bb(".fx"), table: await bb("table") },
};
manifest.facts.workbook = info;
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
await browser.close();
console.log("shot 10-workbook");
