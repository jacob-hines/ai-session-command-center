/**
 * dashboard/beside.js: knows whether a chat is open beside this page, and whether the page is therefore narrow.
 * The chat is its own tab, shown next to this one by Chrome ("split view"). Nothing here can see into it.
 */
let me = 0, chat = 0, narrow = false, side = false;
const listeners = new Set();
export const whenBesideChanges = (fn) => listeners.add(fn);
const closers = new Set();
/** Called with its number when the tab beside this page is closed, by Chrome's own × for example. Not when the whole window closes. */
export const whenBesideCloses = (fn) => closers.add(fn);
/** The number of the tab beside this page, or 0. */
export const beside = () => chat;
/** True while the page has about half a screen. Pages then use their second arrangement. */
export const isHalf = () => chat > 0 || narrow;
/** The sidebar is out of the way while the page is narrow, until you press Library. */
export const sideOpen = (setting) => (isHalf() ? side : setting);
export function toggleHalfSide() { side = !side; for (const fn of listeners) fn(); }

let turn = 0, left = 0; // left: the tab that was beside this page a moment ago. Chrome may end "side by side" before it says the tab is gone
async function look() {
  const mine = ++turn, tab = await chrome.tabs.get(me).catch(() => null), id = tab?.splitViewId ?? -1;
  const other = id === -1 ? 0 : (await chrome.tabs.query({ windowId: tab.windowId })).find((t) => t.splitViewId === id && t.id !== me)?.id || 0;
  if (mine === turn) change(other, innerWidth < 900);
}
function change(nextChat, nextNarrow) {
  if (nextChat === chat && nextNarrow === narrow) return;
  if (chat && !nextChat) { const id = chat; left = id; setTimeout(() => { if (left === id) left = 0; }, 1500); }
  const was = isHalf(); chat = nextChat; narrow = nextNarrow;
  if (isHalf() !== was) side = false;
  document.documentElement.dataset.half = isHalf() ? "yes" : "no";
  for (const fn of listeners) fn();
}
export async function startBeside() {
  me = (await chrome.tabs.getCurrent())?.id || 0;
  document.documentElement.dataset.half = "no";
  for (const e of ["onUpdated", "onRemoved", "onMoved", "onAttached", "onDetached", "onActivated"]) chrome.tabs[e].addListener(look);
  chrome.tabs.onRemoved.addListener((id, info) => { if (id && (id === chat || id === left) && !info.isWindowClosing) { left = 0; for (const fn of closers) fn(id); } });
  let later = 0;
  addEventListener("resize", () => { clearTimeout(later); later = setTimeout(() => { change(chat, innerWidth < 900); if (isHalf()) for (const fn of listeners) fn(); }, 120); });
  await look();
}
