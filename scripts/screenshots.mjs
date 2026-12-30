// Visual QA: serves apps/web/out and captures pages at desktop/tablet/mobile, light/dark/RTL.
// usage: node scripts/screenshots.mjs [outDir] [filter]
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const outDir = process.argv[2] ?? "/projects/sandbox/.work/shots";
const filter = process.argv[3] ?? "";
mkdirSync(outDir, { recursive: true });
const PORT = 4173;
const server = spawn("node", ["apps/web/scripts/serve-out.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 700));

const VIEWPORTS = { desktop: { width: 1440, height: 1000 }, tablet: { width: 768, height: 1024 }, mobile: { width: 390, height: 844 } };
const SHOTS = [
  { name: "home", path: "/", wait: "[aria-label='Your blueprint'], [aria-label='blueprint']", delay: 4200 },
  { name: "home-timeline", path: "/", wait: "[role=tablist]", delay: 4200, click: "#bp-tab-timeline" },
  { name: "home-preflight", path: "/", wait: "[role=tablist]", delay: 4200, click: "#bp-tab-preflight" },
  { name: "workflow", path: "/workflows/de-student-visa-pk/", delay: 1500 },
  { name: "contradictions", path: "/contradictions/", delay: 1500 },
  { name: "workflows", path: "/workflows/", delay: 800 },
  { name: "letter", path: "/letters/gb-deposit-return-request/", delay: 1200 },
  { name: "xray", path: "/xray/?pack=freelance", delay: 800, select: ['select[aria-label="Load a sample"]', "freelance"] },
];
const browser = await chromium.launch();
const errors = [];
for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const theme of ["light", "dark", "rtl"]) {
    if (vpName !== "desktop" && theme === "dark") continue;
    for (const s of SHOTS) {
      const id = `${s.name}-${vpName}-${theme}`;
      if (filter && !id.includes(filter)) continue;
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, colorScheme: theme === "dark" ? "dark" : "light" });
      await ctx.addInitScript((th) => {
        try {
          if (th === "dark") localStorage.setItem("theme", "dark");
          if (th === "rtl") localStorage.setItem("clearpath.locale", "ur");
        } catch {}
      }, theme);
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(`${id}: ${e.message}`));
      page.on("console", (m) => m.type() === "error" && errors.push(`${id} console: ${m.text()}`));
      await page.goto(`http://localhost:${PORT}${s.path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(s.delay ?? 800);
      if (s.select) {
        await page.selectOption(s.select[0], s.select[1]).catch((e) => errors.push(`${id}: select failed ${e.message}`));
        await page.waitForTimeout(1200);
      }
      if (s.click) {
        await page.click(s.click).catch((e) => errors.push(`${id}: click failed ${e.message}`));
        await page.waitForTimeout(900);
      }
      await page.screenshot({ path: join(outDir, `${id}.png`), fullPage: s.name !== "home" });
      await ctx.close();
    }
  }
}
await browser.close();
server.kill();
console.log(errors.length ? `ERRORS:\n${[...new Set(errors)].join("\n")}` : "no page errors");
