#!/usr/bin/env node
// Takes the pictures of the desk and of the split view that the guides show, light and dark, with invented data. Usage: node docs-pictures.mjs
// The banner and the picture of "Paste a diagram" are not made here.
import { join } from "node:path";
import { boot, wait, EXT } from "./harness.mjs";

const out = join(EXT, "../docs/images"), t = await boot({ scale: 2 }), { d } = t, min = 60000;
const card = (tabId, site, label, title, status, ago, detail = "", name = "") => ({ tabId, site, label, title, status, detail, since: Date.now() - ago * min, key: `https://example.com/${tabId}`, seen: true, name });
const CARDS = [
  card(901, "claude_code", "Claude Code", "Add dark mode to the website", "attention", 2.1, "Allow", "Website, for Ana"), card(902, "github", "GitHub Actions", "Build · website", "attention", 5.1, "failed"),
  card(903, "gemini", "Gemini", "Five-day trip to Lisbon", "done", 6.1), card(904, "github", "GitHub Actions", "Tests · website", "done", 9.1, "passed"),
  card(905, "chatgpt", "ChatGPT", "Newsletter: spring issue", "working", 1.1, "", "Goes out on Tuesday"), card(906, "github", "GitHub Actions", "Deploy · photo page", "working", 3.1, "running"),
  card(907, "codex", "Codex", "Speed up the photo page", "parked", 38.1), card(908, "github", "GitHub", "Issues · website", "parked", 52.1)
];
const put = (cards) => d.evaluate(async (cards) => { await chrome.storage.session.set({ chats: Object.fromEntries(cards.map((c) => [c.tabId, c])), temps: Object.fromEntries(cards.filter((c) => c.name).map((c) => [c.key, { name: c.name, muted: false }])) }); }, cards);
const settings = (patch) => d.evaluate(async (p) => { const { settings } = await chrome.storage.local.get("settings"); await chrome.storage.local.set({ settings: { ...settings, ...p } }); }, patch);

await d.setViewportSize({ width: 1384, height: 846 }); await settings({ quiet: false, newsSeen: "1.1" });
await d.evaluate(async () => {
  const s = await import("./lib/store.js"), p = await import("./dashboard/pages.js"), w = await import("./dashboard/widgets.js"), { drawLibrary } = await import("./dashboard/library.js");
  for (const id of [...s.state.items.keys()]) await s.remove("item", id);
  const page = p.page(); page.title = "Today"; page.windows = page.windows.filter((x) => x.type === "board"); Object.assign(page.windows[0], { x: 20, y: 20, w: 1080, h: 360 }); s.save("page", page);
  s.save("page", { id: "site", title: "Website", order: 2, windows: [] });
  for (const [id, name, url, top] of [["w1", "Bookings", "https://bookings.example.com/", true], ["w2", "Site stats", "https://stats.example.com/", false]]) s.save("widget", { id, name, url, icon: "", folder: "", ask: true, top, order: 1 });
  const trips = w.newFolder("Trips", "note"), ideas = p.newItem("note", { title: "Video ideas", body: "x" }), pack = p.newItem("note", { title: "Packing list", body: "x", folder: trips.id }); void ideas; void pack;
  const note = p.newItem("note", { title: "Designer", body: "## Before Friday\n- [x] Which photos can we use?\n- [ ] Is the **logo** final?\n- [ ] Who checks the text?" }); note.fav = true; s.save("item", note);
  const flow = p.newItem("note", { title: "Photo upload", diagram: true, body: "flowchart LR\n A[Choose photos] --> B{Too large?}\n B -->|yes| C[Make smaller]\n B -->|no| D[(Album)]\n C --> D\n D --> E[Share link]" });
  const sticky = p.newItem("sticky", { color: "blue", body: "- [x] Book the train\n- [ ] Call Ana at 15:00\n- [ ] Back up the board" });
  p.showPage(page.id);
  p.openItem(flow.id, { x: 20, y: 394, w: 470, h: 316 }); p.openItem(note.id, { x: 506, y: 394, w: 330, h: 316 }); p.putWidgetOnPage("w2", { x: 852, y: 394 }); const v = page.windows.at(-1); Object.assign(v, { w: 248, h: 116 }); p.openItem(sticky.id, { x: 852, y: 526, w: 248, h: 184 });
  p.drawPage(); w.drawWidgets(); drawLibrary();
});
await wait(900); await d.locator(".win-board .win-bar strong").click(); await d.evaluate(() => document.querySelector("#desk").scrollTo(0, 0)); await d.mouse.move(640, 95);
for (const theme of ["dark", "light"]) { await settings({ theme }); await put(CARDS); await wait(1400); await d.evaluate(() => document.activeElement?.blur()); await d.screenshot({ path: join(out, `desk-${theme}.png`) }); }
await t.ctx.close(); console.log(`Pictures are in ${out}`); process.exit(0);
