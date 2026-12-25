// Starts a throwaway Chromium with the extension, and fake copies of the AI sites on this computer. No real site is contacted.
import https from "node:https";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

let chromium;
try { ({ chromium } = await import("playwright")); } catch { ({ chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || "playwright")); }
export const HERE = dirname(fileURLToPath(import.meta.url));
export const EXT = resolve(process.argv[2] || join(HERE, "../extension"));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function boot({ ext = EXT, dashboard = true, scale } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), "cc-")), log = [];
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(tmp, "k"), "-out", join(tmp, "c"), "-days", "2", "-subj", "/CN=test"], { stdio: "ignore" });
  const server = https.createServer({ key: readFileSync(join(tmp, "k")), cert: readFileSync(join(tmp, "c")) }, (q, r) => {
    log.push((q.headers.host || "").split(":")[0] + q.url);
    const icon = /\/(?:favicon|icon)[\w-]*\.(?:svg|ico)/.exec(q.url); // a real picture: Chrome doesn't tell an extension about an icon it couldn't load
    if (icon) { r.writeHead(200, { "content-type": "image/svg+xml" }); return r.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="${/pending/.test(q.url) ? "orange" : /failure/.test(q.url) ? "red" : /success/.test(q.url) ? "green" : "#2255cc"}"/></svg>`); }
    r.writeHead(200, { "content-type": "text/html; charset=utf-8", "access-control-allow-origin": "*" });
    r.end(`<!doctype html><title>Fake chat ${q.url}</title><main><button id="other">Copy</button><p>chat text that must never leave the page</p></main>`);
  });
  await new Promise((ok) => server.listen(0, ok));
  const ctx = await chromium.launchPersistentContext(join(tmp, "profile"), {
    channel: process.env.CHROMIUM_PATH ? undefined : "chromium", executablePath: process.env.CHROMIUM_PATH, headless: true, ignoreHTTPSErrors: true, viewport: { width: 1360, height: 860 }, deviceScaleFactor: scale,
    args: ["--no-proxy-server", "--ignore-certificate-errors", `--host-resolver-rules=MAP * 127.0.0.1:${server.address().port}`, `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...(scale ? [`--force-device-scale-factor=${scale}`] : [])]
  });
  const sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const id = new URL(sw.url()).host, home = `chrome-extension://${id}/dashboard.html`, errors = [];
  let pass = 0, fail = 0;
  const t = {
    ctx, sw, id, home, tmp, errors, server,
    ok(name, good, extra) { good ? pass++ : fail++; console.log(`${good ? "PASS" : "FAIL"}  ${name}${good ? "" : "\n      -> " + String(JSON.stringify(extra)).slice(0, 700)}`); },
    section: (s) => console.log(`\n# ${s}`),
    requests: () => log.filter((l) => !/favicon|ListAccounts|^accounts\.google/.test(l)), clearRequests: () => { log.length = 0; },
    async dash(hash = "") { const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text())); await p.goto(home + hash); await p.waitForSelector("html[data-ready]"); return p; },
    async chat(host, path = "/") { const p = await ctx.newPage(); await p.goto(`https://${host}${path}`); await wait(500); return p; },
    saved: (p) => p.evaluate(() => chrome.storage.local.get(null)), memory: (p) => p.evaluate(() => chrome.storage.session.get(null)),
    tally: () => [pass, fail], add(p, f) { pass += p; fail += f; }, // for a run in two browsers
    async done() { await ctx.close(); server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
  };
  if (dashboard) { await wait(500); t.d = await t.dash(); }
  return t;
}
export const working = (p, on) => p.evaluate((on) => { document.querySelector("#stopb")?.remove(); if (on) { const b = document.createElement("button"); b.id = "stopb"; b.dataset.testid = "stop-button"; b.textContent = "Stop"; document.body.append(b); } }, on);
