/**
 * dashboard/viewer-frame.js: the dashboard's side of the locked viewer (see viewer/viewer.js).
 * Nothing that comes back from the box is trusted: only six kinds of message are understood, a link is
 * shown to you in full before it opens, and a ticked box is no more than its number.
 */
import { el, dialog } from "./ui.js";
import { state } from "../lib/store.js";
import { escape } from "./closing.js";

const frames = new Map(); // the box's window -> { ready, text, pressed, ticked }
let asking = false, colors = {};
/** The colors picked in Settings, passed on to every box. */
export function setViewerColors(next) { colors = next; }

function show(f, box) { f.ready && f.text !== null && box.contentWindow?.postMessage({ type: "show", id: 1, text: f.text, theme: state.settings.theme, colors, ticks: Boolean(f.ticked) }, "*"); }

/** ticked(nth, count): a box in the text was ticked, the nth of so many. Without it the boxes are only for looking at. */
export function viewerFrame(text, pressed = () => {}, ticked = null) {
  const frame = el("iframe", { class: "viewer", src: "viewer/viewer.html", title: "Formatted view" });
  const mine = { ready: false, text, frame, pressed, ticked };
  frame.addEventListener("load", () => frames.set(frame.contentWindow, mine));
  return { frame, update(next) { if (mine.text !== next) { mine.text = next; show(mine, frame); } }, redraw: () => show(mine, frame),
    /** The text changed in a way the box already shows, so it isn't drawn again and doesn't jump. */
    settle(next) { mine.text = next; } };
}
export function redrawAll() { for (const [w, f] of frames) if (f.frame.isConnected) show(f, f.frame); else frames.delete(w); }

addEventListener("message", async (e) => {
  const f = frames.get(e.source) || [...document.querySelectorAll("iframe.viewer")].filter((x) => x.contentWindow === e.source).map((frame) => ({ frame }))[0];
  if (!f || typeof e.data?.type !== "string") return;
  if (e.data.type === "ready") {
    // "ready" can arrive just before the load event, so wait for it.
    const wait = () => { const m = frames.get(e.source); if (m) { m.ready = true; show(m, m.frame); } else if (f.frame.isConnected) setTimeout(wait, 20); };
    wait();
  }
  if (e.data.type === "shown") { f.frame.dataset.shown = String(Number(f.frame.dataset.shown || 0) + 1); f.frame.dataset.failed = String(Number(e.data.failed) || 0); }
  if (e.data.type === "pressed") f.pressed?.();
  if (e.data.type === "tick" && Number.isInteger(e.data.nth) && Number.isInteger(e.data.count)) f.ticked?.(e.data.nth, e.data.count);
  if (e.data.type === "escape") escape(); // the cursor was in the box, so the page itself didn't get the key
  if (e.data.type === "link" && !asking) {
    let url; try { url = new URL(String(e.data.url)); } catch { return; }
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return;
    asking = true;
    const shown = url.href.length > 4000 ? `${url.href.slice(0, 4000)}…` : url.href;
    const extra = url.href.length > 4000 ? el("p", { class: "soft", textContent: `Warning: this address is ${url.href.length.toLocaleString()} characters long and truncated above.` }) : null;
    const yes = await dialog("Open this link?", [
      el("p", { class: "link-host", textContent: `Site: ${url.host}` }),
      el("p", { class: "address", textContent: shown }),
      extra,
      el("p", { textContent: "It came from your note or diagram. Open it only if you recognise the site." })
    ].filter(Boolean), [["Cancel", null], ["Open in a new tab", "yes", "primary"]]);
    asking = false;
    if (yes) chrome.tabs.create({ url: url.href });
  }
});
