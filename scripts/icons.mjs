// Renders the SVG app icon to PNGs (192, 512, maskable 512) with headless Chromium. Run after editing icon.svg.
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const svg = readFileSync("apps/web/public/icon.svg", "utf8");
const browser = await chromium.launch();
for (const [name, size, pad] of [["icon-192.png", 192, 0], ["icon-512.png", 512, 0], ["icon-maskable-512.png", 512, 0.18]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const inner = Math.round(size * (1 - pad * 2));
  await page.setContent(`<html><body style="margin:0;background:${pad ? "#2f6db5" : "transparent"};display:grid;place-items:center;height:${size}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</body></html>`);
  await page.screenshot({ path: `apps/web/public/${name}`, omitBackground: !pad });
  await page.close();
}
await browser.close();
console.log("icons written");
