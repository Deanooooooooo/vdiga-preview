// CI only: full-page screenshots of preview URLs at 390 and 1440 px, Chromium + WebKit.
import { chromium, webkit } from "playwright";
import { mkdirSync } from "node:fs";
const urls = process.argv.slice(2);
mkdirSync("shots", { recursive: true });
for (const [name, type] of [["chromium", chromium], ["webkit", webkit]]) {
  const browser = await type.launch();
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 900 }, deviceScaleFactor: width < 600 ? 2 : 1, locale: "bg-BG" });
    for (const url of urls) {
      const slug = new URL(url).pathname.replace(/\W+/g, "-").replace(/^-|-$/g, "") || "home";
      await page.goto(url, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "*{animation:none!important;transition:none!important} [class*='cookie'],[id*='cookie']{display:none!important} [data-v3-play],[data-hv]{opacity:1!important;transform:none!important}" });
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } scrollTo(0, 0); });
      await page.waitForTimeout(800);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      console.log(name, width, slug, "horizontal overflow px:", overflow);
      if (name === "webkit" && width === 1440) continue;
      await page.screenshot({ path: `shots/${slug}-${name}-${width}-full.png`, fullPage: true });
    }
    await page.close();
  }
  await browser.close();
}
