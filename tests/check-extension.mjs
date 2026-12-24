#!/usr/bin/env node
// Checks a Chrome extension folder for common security mistakes. Usage: node check-extension.mjs <folder>
// To record a risky permission that was agreed to: --allow cookies,identity
// It reads files only. It never runs the extension. A clean result is a start, not proof of safety.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, extname } from "node:path";

const root = process.argv[2];
const allowed = new Set((process.argv[process.argv.indexOf("--allow") + 1] || "").split(",").filter(() => process.argv.includes("--allow")));
if (!root) { console.error("Usage: node check-extension.mjs <extension folder>"); process.exit(2); }
const out = [];
const fail = (rule, where, why) => out.push(["FAIL", rule, where, why]);
const warn = (rule, where, why) => out.push(["WARN", rule, where, why]);

const files = [];
(function walk(d) { for (const n of readdirSync(d)) { if (n === "node_modules" || n === ".git") { warn("extra-files", n, "Leave this folder out of the package."); continue; } const p = join(d, n); statSync(p).isDirectory() ? walk(p) : files.push(p); } })(root);
const rel = (p) => relative(root, p);

let m;
try { m = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")); } catch (e) { console.error("No readable manifest.json in that folder: " + e.message); process.exit(2); }

/* ---- manifest ---- */
if (m.manifest_version !== 3) fail("manifest-v3", "manifest.json", "Must be Manifest V3.");
const broad = (h) => h === "<all_urls>" || /^(\*|https?):\/\/(\*|\*\.(com|net|org|io|ai|co|app|dev))\//.test(h);
const hosts = [...(m.host_permissions || []), ...(m.content_scripts || []).flatMap((c) => c.matches || [])];
for (const h of new Set(hosts)) {
  if (broad(h)) fail("broad-hosts", h, "Runs on every site. Name the exact sites.");
  else if (/^(http|\*):/.test(h)) fail("http-host", h, "Use https only.");
}
for (const h of m.optional_host_permissions || []) if (broad(h)) warn("broad-optional-hosts", h, "Even optional access should name the sites.");
const RISKY = { debugger: "Can control any tab.", nativeMessaging: "Can run programs on the computer.", management: "Can switch off other extensions.", proxy: "Can reroute all traffic.", cookies: "Can read sign-in cookies for its sites.", history: "Reads browsing history.", webRequest: "Sees all requests to its sites.", webRequestBlocking: "Can change requests.", clipboardRead: "Reads whatever is on the clipboard.", browsingData: "Can wipe browser data.", desktopCapture: "Can record the screen.", pageCapture: "Saves whole pages.", tabCapture: "Records tabs.", userScripts: "Runs code that is not in the package.", declarativeNetRequest: "Can change requests and security headers.", identity: "Handles sign-in tokens." };
for (const p of [...(m.permissions || []), ...(m.optional_permissions || [])]) {
  if (RISKY[p]) allowed.has(p) ? warn("risky-permission", p, RISKY[p] + " It was agreed to. Say so in docs/HOW-IT-WORKS.md, with the reason.") : fail("risky-permission", p, RISKY[p] + " Needs a written reason and a clear yes. Then run this with --allow " + p + ".");
  if (p === "tabs") warn("tabs-permission", p, "Reveals every tab's address. Host permission for the needed sites is usually enough.");
  if (p === "downloads") warn("downloads-permission", p, "A download link in the panel needs no permission.");
}
const csp = m.content_security_policy?.extension_pages || "";
if (!csp) fail("csp-missing", "manifest.json", "Set a policy that starts with default-src 'none'.");
else {
  const get = (d) => (csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(d + " ")) || "").split(/\s+/).slice(1);
  if (!/default-src 'none'/.test(csp)) warn("csp-default", "manifest.json", "Start from default-src 'none' and add only what is used.");
  if (/unsafe-eval|unsafe-inline|wasm-unsafe-eval/.test(csp)) (/script-src[^;]*unsafe/.test(csp) ? fail : warn)("csp-unsafe", "manifest.json", "Remove unsafe-* from the policy.");
  const conn = get("connect-src");
  if (!conn.length && !/default-src 'none'/.test(csp)) fail("csp-connect", "manifest.json", "Without connect-src, extension pages can call any server.");
  for (const c of conn) if (/^(\*|https:|http:.*|https:\/\/\*)$/.test(c)) fail("csp-connect", c, "Name the exact servers.");
  if (!/require-trusted-types-for 'script'/.test(csp)) warn("trusted-types", "manifest.json", "Add require-trusted-types-for 'script'; trusted-types 'none' so Chrome blocks innerHTML.");
}
if (m.externally_connectable?.matches?.length) warn("external-messages", "manifest.json", "Websites can message this extension: " + m.externally_connectable.matches.join(", "));
if (m.externally_connectable === undefined) warn("external-messages", "manifest.json", "Other extensions may try to connect. Run tools/new-key.mjs, which allows only the extension itself.");
if (m.externally_connectable && !m.externally_connectable.matches?.length && !m.externally_connectable.ids?.length) warn("external-messages", "manifest.json", "An empty list works, but Chrome then shows an Errors button on the extension's card. Run tools/new-key.mjs instead.");
if (!m.key) warn("no-fixed-id", "manifest.json", "Without a key, moving the folder gives the extension a new ID and its saved data is lost. Run tools/new-key.mjs once.");
const boxed = (m.sandbox?.pages || []).map((p) => p.replace(/[^/]*$/, "")); // folders of locked "sandbox" pages
if (boxed.length) {
  const box = m.content_security_policy?.sandbox || "";
  if (!/default-src 'none'/.test(box) || !/connect-src 'none'/.test(box)) fail("sandbox-network", "manifest.json", "A sandbox page needs its own policy: default-src 'none' and connect-src 'none'.");
  if (/allow-same-origin|allow-popups|allow-top-navigation/.test(box)) fail("sandbox-open", "manifest.json", "These allow-* words let code out of the box.");
  if (!files.some((f) => boxed.some((b) => rel(f).replaceAll("\\", "/").startsWith(b)) && !/[\\/]vendor[\\/]/.test(f) && /\.js$/.test(f) && /\(\?:webkit\)\?RTC|RTCPeerConnection/.test(readFileSync(f, "utf8")))) warn("sandbox-webrtc", "manifest.json", "The policy doesn't cover WebRTC, so code that takes over the sandbox page could send out what it shows. Switch it off in the page's first script. See extension/viewer/lock.js.");
  if (/unsafe-eval/.test(box)) warn("sandbox-eval", "manifest.json", "Only if a library can't work without it.");
}
// Scripts that run inside websites: listed in the manifest, or injected by file name.
const inPages = new Set((m.content_scripts || []).flatMap((c) => c.js || []).map((p) => p.replace(/^\//, "")));
for (const f of files) if (/\.m?js$/.test(f)) for (const x of readFileSync(f, "utf8").matchAll(/\bfiles\s*:\s*\[([^\]]*)\]/g)) for (const n of x[1].matchAll(/["'`]\/?([^"'`]+\.m?js)["'`]/g)) inPages.add(n[1]);
for (const w of m.web_accessible_resources || []) warn("web-accessible", (w.resources || []).join(", "), "Websites can load these files and detect the extension.");
if (m.update_url && !/clients2\.google\.com/.test(m.update_url)) fail("update-url", m.update_url, "Updates would come from outside the Chrome Web Store.");

/* ---- files ---- */
const JS = [
  [fail, "html-injection", /\.(innerHTML|outerHTML)\s*\+?=(?!=)|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(|createContextualFragment\s*\(/, "Use createElement and textContent."],
  [fail, "runs-text-as-code", /\beval\s*\(|new\s+Function\s*\(|set(Timeout|Interval)\s*\(\s*["'`]/, "Never turn text into code."],
  [fail, "remote-code", /(importScripts|import)\s*\(?\s*["'`]https?:/, "All code must be inside the package."],
  [fail, "header-stripping", /X-Frame-Options|frame-ancestors['"]?\s*,\s*operation|modifyHeaders/i, "Never remove a site's security headers."],
  [warn, "main-world", /world\s*:\s*["'`]MAIN/, "Runs beside the page's own code, where the page can tamper with it."],
  [warn, "open-shadow", /attachShadow\s*\(\s*\{\s*mode\s*:\s*["'`]open/, "The page can press these buttons. Use the side panel."],
  [warn, "external-messages", /onMessageExternal|onConnectExternal/, "Check the sender against an exact list."],
  [warn, "cookie-access", /document\.cookie|chrome\.cookies/, "Never read sign-in cookies."],
  [warn, "cross-site-cookies", /credentials\s*:\s*["'`]include/, "Sends sign-in cookies. Check that the address is fixed, never taken from a page."],
  [warn, "postmessage-any", /postMessage\s*\([^)]*["'`]\*["'`]/, "Name the exact receiver."],
  [warn, "auto-submit", /\.submit\s*\(\s*\)|requestSubmit\s*\(/, "Submitting must be the person's own click."]
];
// Chrome's policy covers the extension's own pages, not scripts inside websites: those follow the website's rules, so they
// can send out anything they can read. No rule in the manifest stops that. The code itself must not do it.
const SENDS = [
  [/\bfetch\b|\bXMLHttpRequest\b|\bsendBeacon\b|\bWebSocket\b|\bEventSource\b|\bWebTransport\b|\bRTCPeerConnection\b/, fail, "sends-from-page", "This script runs inside a website, where the extension's policy doesn't apply: it can send that page's content anywhere. Report to the background worker instead."],
  [/\bnew\s+(?:Image|Worker|SharedWorker)\b|\bimport\s*\(|\.(?:src|srcset|href|action)\s*=(?!=)|setAttribute\s*\(\s*["'`](?:src|srcset|href|action)["'`]|\blocation\s*(?:\.\w+\s*)?=(?!=)|\bwindow\s*\.\s*open\s*\(|createElement\s*\(\s*["'`](?:img|script|iframe|link|form)["'`]/, warn, "may-send-from-page", "Loading an address from inside a website can carry data out. Check that nothing from the page goes into it."]
];
const SECRET = /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|\b(?:sk-(?:ant-|proj-)[A-Za-z0-9_-]{16,}|sk_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AIza[0-9A-Za-z_-]{35}|xox[abprs]-[A-Za-z0-9-]{16,})|CF-Access-Client-Secret["']?\s*[:=]\s*["'][^"']{10,}/;
const HIDDEN = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\u3164\ufeff\uffa0\u{e0000}-\u{e0fff}]/u;
const vendorNote = files.some((f) => /vendor[\\/]SOURCES\.md$/.test(f));
for (const f of files) {
  const ext = extname(f);
  if (/\.(pem|key|env|p12|crx)$/.test(f) || /(^|\/)\.env/.test(rel(f))) fail("secret-file", rel(f), "Must not ship in the package.");
  if (![".js", ".mjs", ".html", ".css", ".json", ".md", ".txt"].includes(ext)) continue;
  const text = readFileSync(f, "utf8");
  if (/(^|[\\/])vendor[\\/]/.test(rel(f))) { // other people's code: not read line by line, so it must be accounted for
    if (ext === ".js" || ext === ".mjs") (vendorNote ? warn : fail)("third-party-code", rel(f), vendorNote ? "Compare its fingerprint with SOURCES.md, and keep it inside a sandbox page." : "Add vendor/SOURCES.md with the name, version, where it came from and its SHA-256.");
    continue;
  }
  const inBox = boxed.some((b) => rel(f).replaceAll("\\", "/").startsWith(b) && b);
  if (SECRET.test(text)) fail("secret-in-code", rel(f), "Anyone with the files can read it. Move it to your server and replace it now.");
  const lines = text.split("\n"), inPage = inPages.has(rel(f).replaceAll("\\", "/"));
  lines.forEach((l, i) => {
    const at = `${rel(f)}:${i + 1}`;
    if (HIDDEN.test(l)) warn("hidden-characters", at, "Invisible characters can disguise code or file names.");
    if (l.length > 2000 && /\.m?js$/.test(f)) warn("unreadable-code", at, "Very long line. Ask for the readable version.");
    if (/\.m?js$/.test(f)) {
      const code = l.replace(/^\s*(\/\/|\*|\/\*).*$/, "").replace(/(^|\s)\/\/\s.*$/, "");
      if (inPage) for (const [re, level, rule, why] of SENDS) if (re.test(code)) { level(rule, at, why); break; }
      if (/\bnew\s+(?:webkit)?RTC/.test(code) && !inPage) warn("webrtc", at, "Chrome's policy doesn't cover WebRTC: it can contact any server, whatever connect-src says.");
      for (const [level, rule, re, why] of JS) if (re.test(code)) (inBox && ["html-injection", "postmessage-any"].includes(rule) ? warn : level)(rule, at, inBox ? "Inside a sandbox page, so it is contained. The other side must still distrust what comes back." : why);
    }
    if (ext === ".html") {
      if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(l)) fail("inline-script", at, "Move it to a .js file.");
      if (/<(script|link|img|iframe)[^>]+(src|href)=["']?(https?:)?\/\//i.test(l)) fail("remote-asset", at, "Keep every asset inside the package.");
      if (/\son[a-z]+\s*=\s*["']/i.test(l)) fail("inline-handler", at, "Use addEventListener.");
    }
  });
  if (/\.m?js$/.test(f) && /runtime\.onMessage\.addListener/.test(text) && !/sender\??\.(id|url|origin)/.test(text)) fail("unchecked-messages", rel(f), "Check who sent the message before acting on it.");
}

const order = { FAIL: 0, WARN: 1 };
out.sort((a, b) => order[a[0]] - order[b[0]]);
for (const [level, rule, where, why] of out) console.log(`${level}  ${rule.padEnd(22)} ${where}\n      ${why}`);
const fails = out.filter((o) => o[0] === "FAIL").length;
console.log(`\n${m.name} ${m.version}: ${fails} must fix, ${out.length - fails} to look at.`);
console.log(`Asks for: ${(m.permissions || []).join(", ") || "no permissions"}. Sites: ${[...new Set(hosts)].join(", ") || "none"}.`);
process.exit(fails ? 1 : 0);
