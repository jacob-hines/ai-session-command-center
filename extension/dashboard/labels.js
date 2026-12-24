/**
 * dashboard/labels.js: the short label that says what a button does. It appears when you point at the button, or reach it
 * with the Tab key. The text is in the button's data-tip. Chrome's own labels take longer to appear.
 */
import { el } from "./ui.js";
const WAIT = 200; // ms. Moving on to the next button shows its label at once
const bubble = el("div", { id: "label", popover: "manual", "aria-hidden": "true" }); // a popover, so it also shows on top of a dialog
let on = null, timer = 0, last = 0, tabbed = false;

function hide() { clearTimeout(timer); on = null; if (bubble.matches(":popover-open")) { bubble.hidePopover(); last = performance.now(); } }
function show() {
  if (!on?.isConnected || !on.dataset.tip) return hide();
  bubble.textContent = on.dataset.tip; bubble.showPopover();
  const b = on.getBoundingClientRect(), w = bubble.offsetWidth, h = bubble.offsetHeight, below = b.bottom + 7;
  bubble.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, b.left + b.width / 2 - w / 2))}px`;
  bubble.style.top = `${below + h > innerHeight - 4 ? b.top - h - 7 : below}px`;
}
function over(target) {
  const next = target?.closest?.("[data-tip]") || null;
  if (next === on) return;
  const quick = performance.now() - last < 300 || bubble.matches(":popover-open");
  hide(); on = next;
  if (on) timer = setTimeout(show, quick ? 0 : WAIT);
}

export function startLabels() {
  document.body.append(bubble);
  document.addEventListener("pointerover", (e) => over(e.target));
  document.documentElement.addEventListener("pointerleave", hide);
  document.addEventListener("focusin", (e) => { if (tabbed) over(e.target); tabbed = false; });
  document.addEventListener("keydown", (e) => { hide(); tabbed = e.key === "Tab"; }, true);
  for (const type of ["pointerdown", "dragstart", "scroll", "wheel"]) document.addEventListener(type, hide, { capture: true, passive: true });
  addEventListener("blur", hide);
}
