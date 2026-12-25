/**
 * dashboard/closing.js: the Escape key, closing a chat that is open beside the board without losing its tab, and the way back.
 *
 * Chrome puts a small × of its own on the chat's half. It closes the whole tab, and the tile leaves the board. An extension
 * can't change that button, so there is a reminder that shows the right one, the Escape key, and a way back afterwards.
 */
import { $, el, iconButton, toast } from "./ui.js";
import { state, save } from "../lib/store.js";
import { beside, whenBesideChanges } from "./beside.js";
import { closeUnusedPaste } from "./files.js";

/** The chat becomes an ordinary tab again. */
export const closeChat = () => chrome.runtime.sendMessage({ type: "PUT_BACK" }).catch(() => {});

/* ---------- the reminder ---------- */
let tip = null, watch = 0;
function hideTip() { clearInterval(watch); tip?.remove(); tip = null; }
/** what: "chat", or "page" for a GitHub tab. */
export function showTip(what = "chat") {
  hideTip();
  if (!state.settings.closeTip) return;
  const never = el("input", { type: "checkbox", onchange: () => { state.settings.closeTip = !never.checked; save("settings", state.settings); } });
  // Escape reaches this page only while the cursor is on its side, and a selected window comes first. The hint shows only when the key would close the chat.
  const esc = el("kbd", { textContent: "Esc" }), hint = () => { esc.hidden = !document.hasFocus() || Boolean(document.querySelector(".win.selected")); };
  tip = el("section", { class: "loud tip", role: "status" },
    el("strong", { textContent: `Done with this ${what}? Close it here.` }),
    el("p", { textContent: `Don't use the small × at the bottom of the ${what}. It closes the whole tab, and the ${what} leaves your board.` }),
    el("div", { class: "row" }, el("button", { type: "button", class: "act", onclick: () => { hideTip(); closeChat(); } }, `Close ${what}`, esc), el("label", { class: "check" }, never, "Don't show this again")),
    iconButton("close", "Close this message", hideTip, { class: "plain" }));
  $("loud").append(tip); hint(); watch = setInterval(hint, 300);
}

/* ---------- the Escape key ---------- */
let closeSelected = () => false;
/** pages.js says how to close the selected note, prompt, diagram or sticky note. `fn` answers whether there was one. */
export const closesSelected = (fn) => { closeSelected = fn; };
/** One thing at a time: an open dialog or menu closes itself, then what is selected, then the chat beside the board. Otherwise nothing. */
export function escape() {
  if (document.querySelector("dialog[open], .menu:popover-open") || closeSelected() || !beside()) return;
  hideTip(); closeChat();
}

/* ---------- the way back, for 5 seconds: after Escape closed a window, and after Chrome's own × closed a chat ---------- */
const SHOWN = 5000;
let bar = null;
export function offerBack(name, what, act) {
  bar?.remove();
  let timer = 0;
  const mine = el("div", { class: "loud reopen", role: "status" }, el("p", {}, el("strong", { textContent: name }), what),
    el("button", { type: "button", class: "act", textContent: "Reopen", onclick: () => { gone(); act(); } }));
  const gone = () => { clearTimeout(timer); mine.remove(); if (bar === mine) bar = null; }, start = () => { clearTimeout(timer); timer = setTimeout(gone, SHOWN); };
  mine.addEventListener("pointermove", () => clearTimeout(timer)); mine.addEventListener("pointerleave", start); // it waits while you point at it, but not because it appeared under a pointer that lies still
  document.body.append(bar = mine); start();
}
export const offerReopen = (name, key) => offerBack(name, " was closed, so it left your board.", async () => {
  if (!(await chrome.runtime.sendMessage({ type: "REOPEN", key }).catch(() => null))?.ok) toast("It couldn't be reopened. Open it again on its own site, and its card comes back.");
});

export function startClosing() {
  whenBesideChanges(() => { if (!beside()) { hideTip(); closeUnusedPaste(); } });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.repeat && !e.isComposing && !e.defaultPrevented && !e.target.closest?.("input[type=search]")) escape(); });
}
