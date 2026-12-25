#!/usr/bin/env node
// Takes pictures of the main screens, light and dark, so you can LOOK at them. Passing tests don't mean it looks right.
// Usage: node look.mjs [extension folder] [folder for the pictures, default ./pictures]
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { boot, wait, working, HERE } from "./harness.mjs";
import { slip, ascii } from "./diagrams.mjs";

const out = resolve(process.argv[3] || join(HERE, "pictures")); mkdirSync(out, { recursive: true });
const t = await boot(), { d } = t;
const add = async (title, text) => { await d.click("#addDiagram"); await d.fill("dialog textarea", text); await d.fill("dialog input", title); await d.click("dialog button:has-text('Save and open')"); await wait(200); };
const theme = (name) => d.evaluate(async (theme) => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, theme } }); }, name);

const a = await t.chat("claude.ai", "/code/abc"), b = await t.chat("chatgpt.com", "/c/1"), c = await t.chat("gemini.google.com", "/app/9");
await a.evaluate(() => { document.title = "Import job"; }); await b.evaluate(() => { document.title = "Review of the plan"; });
await c.evaluate(() => { document.title = "Cost codes"; const x = document.createElement("button"); x.textContent = "Approve"; document.body.append(x); });
await working(a, true); await wait(2500); await d.bringToFront();
await d.click("#newPage"); await d.fill("dialog input:not([type=checkbox])", "Architecture"); await d.check("dialog label:has-text('Kanban board') input"); await d.click("dialog button:has-text('Create page')");
await add("Upload flow", slip.parens); await add("Drawn with characters", ascii);
await d.click("#addNote"); await d.keyboard.type("Questions"); await d.locator(".win-note .note-text").last().fill("# Ask\n- [x] Who owns the queue?\n- [ ] Is the bucket private?");
await d.click("#tidy"); await d.click("#addSticky"); await d.keyboard.type("Check the retry rule"); await wait(1500);
for (const name of ["light", "dark"]) {
  await theme(name); await wait(1500); await d.screenshot({ path: join(out, `${name}-1-page.png`) });
  await d.click("#addDiagram"); await d.fill("dialog textarea", slip.braces); await wait(1500); await d.screenshot({ path: join(out, `${name}-2-paste.png`) }); await d.keyboard.press("Escape");
  await d.click("#openSettings"); await wait(400); await d.screenshot({ path: join(out, `${name}-3-settings.png`) }); await d.keyboard.press("Escape");
  await d.click("#openHelp"); await wait(400); await d.screenshot({ path: join(out, `${name}-4-help.png`) }); await d.click('dialog button[aria-label="Close Help"]');
}
await d.setViewportSize({ width: 820, height: 700 }); await wait(500); await d.screenshot({ path: join(out, "dark-5-small-window.png") });
await t.ctx.close();
console.log(`Pictures are in ${out}`);
process.exit(0);
