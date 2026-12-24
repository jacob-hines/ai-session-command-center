/**
 * dashboard/pages.js: your pages. Each page is a desk that holds windows: the board, diagrams, notes, prompts and sticky notes.
 * Closing a window only takes it off the page. What it showed stays in the library.
 *
 * Every page has two arrangements: one for the whole screen, and one for when a chat is open beside it. The second is
 * worked out each time, until you move something in it. From then on it is kept as well.
 */
import { $, el, toast, dialog, confirm, field, pastMiddle, iconButton } from "./ui.js";
import { state, save, remove, newId, inOrder, COLORS } from "../lib/store.js";
import { floatingWindow } from "./windows.js";
import { viewerFrame } from "./viewer-frame.js";
import { closesSelected, offerBack } from "./closing.js";
import { board } from "./board.js";
import { downloadItem } from "./files.js";
import { KINDS, kindOf, titleOf, holdsDiagram } from "./kinds.js";
import { isHalf } from "./beside.js";
const { DiagramSource } = globalThis;

let current = ""; // id of the page on screen
const open = new Map(); // window id -> { root, refresh, close }. The board has no close: it can't be selected
const shownAs = new Map(); // window id -> "view" or "edit", while its page is on screen
/** How something opens: a diagram in View. A note or prompt the way you last had it, and a new one in Edit. */
const opensAs = (item) => (kindOf(item) === "diagram" || item.view ? "view" : "edit");
function rememberView(item, how) { if (kindOf(item) !== "diagram" && item.view !== (how === "view")) { item.view = how === "view"; save("item", item); } }
let selected = ""; // window id: what you last opened, clicked or typed in. It has an outline, and Escape closes it
export const page = () => state.pages.get(current) || inOrder(state.pages)[0];

/* ---------- where things are ---------- */
const GAP = 12, auto = new Map(); // window id -> where it sits beside a chat, as long as you haven't moved anything there
const isSticky = (w) => state.items.get(w.item)?.kind === "sticky";
const boxOf = (w) => (isHalf() ? w.half || auto.get(w.id) || w : w);
const allBoxes = () => page().windows.map(boxOf);
/** Beside a chat there is about half the width: the board on top, everything else below it at full width, sticky notes in rows. */
function arrange() {
  auto.clear();
  if (!isHalf()) return;
  const W = Math.max(280, $("desk").clientWidth - 2 * GAP), list = [...page().windows].sort((a, b) => a.y - b.y || a.x - b.x);
  let y = GAP, z = 0;
  const put = (w, box) => auto.set(w.id, { ...box, z: ++z });
  for (const w of list.filter((x) => x.type === "board")) { const h = Math.max(260, Math.min(440, Math.round($("desk").clientHeight * 0.6))); put(w, { x: GAP, y, w: W, h }); y += h + GAP; }
  let x = GAP, row = 0;
  for (const w of list.filter(isSticky)) { const sw = Math.min(w.w, W); if (x > GAP && x + sw > GAP + W) { x = GAP; y += row + GAP; row = 0; } put(w, { x, y, w: sw, h: w.h }); x += sw + GAP; row = Math.max(row, w.h); }
  if (row) y += row + GAP;
  for (const w of list.filter((v) => v.type !== "board" && !isSticky(v))) { put(w, { x: GAP, y, w: W, h: Math.min(w.h, 420) }); y += Math.min(w.h, 420) + GAP; }
}
/** You moved something beside a chat: from now on this page keeps that arrangement. */
function keepHalf() { if (isHalf()) for (const w of page().windows) w.half ||= auto.get(w.id) || { x: w.x, y: w.y, w: w.w, h: w.h, z: w.z }; }
/** The width changed, or a chat was opened or closed beside the page. */
export function rearrange() { arrange(); drawPage(); }

const top = () => Math.max(0, ...allBoxes().map((b) => b.z));
const toFront = (z) => (z === top() && allBoxes().filter((b) => b.z === z).length === 1 ? z : top() + 1);
const savePage = (final = true) => save("page", page(), { wait: !final });

/* ---------- tabs ---------- */
export function drawTabs() {
  $("tabs").replaceChildren(...inOrder(state.pages).map((p) => el("button", {
    type: "button", class: "tab", role: "tab", "aria-selected": String(p.id === current), textContent: p.title, draggable: true, tip: "Click to open. Double-click to rename. Drag to reorder.",
    onclick: () => { if (p.id !== current) showPage(p.id); }, ondblclick: editPage,
    ondragstart: (e) => e.dataTransfer.setData("text/x-aiscc-page", p.id),
    ondragover: (e) => { if (e.dataTransfer.types.includes("text/x-aiscc-page")) e.preventDefault(); },
    ondrop: (e) => {
      const id = e.dataTransfer.getData("text/x-aiscc-page"); if (!id || id === p.id) return;
      e.preventDefault();
      const list = inOrder(state.pages).filter((x) => x.id !== id); list.splice(list.findIndex((x) => x.id === p.id) + (pastMiddle(e, true) ? 1 : 0), 0, state.pages.get(id));
      list.forEach((x, i) => { x.order = i + 1; save("page", x); }); drawTabs();
    }
  })));
}

export function showPage(id) {
  current = state.pages.has(id) ? id : inOrder(state.pages)[0].id;
  history.replaceState(null, "", `#${current}`);
  for (const w of open.values()) w.root.remove();
  open.clear(); shownAs.clear(); selected = "";
  $("desk").scrollTo(0, 0);
  drawTabs(); arrange(); drawPage();
}

/** Brings the screen in line with what is saved, touching only what changed. */
export function drawPage() {
  if (!state.pages.has(current)) return showPage("");
  const want = new Map(page().windows.map((w) => [w.id, w]));
  if (isHalf() && page().windows.some((w) => !w.half && !auto.has(w.id))) arrange();
  for (const [id, w] of open) if (!want.has(id)) { w.root.remove(); open.delete(id); }
  for (const [id, thing] of want) {
    const has = open.get(id);
    if (has?.thing === thing) { has.refresh?.(); continue; }
    let made = null;
    try { made = thing.type === "board" ? boardWindow(thing) : isSticky(thing) ? stickyWindow(thing) : itemWindow(thing); } catch (e) { console.error(e); } // the others are still shown
    if (!made) continue;
    made.thing = thing;
    if (has) has.root.replaceWith(made.root); else $("mat").append(made.root);
    open.set(id, made);
  }
  $("nothing").hidden = want.size > 0;
  $("addBoard").disabled = page().windows.some((w) => w.type === "board");
  select(selected);
  stretch();
}
/**
 * Keeps the desk larger than what lies on it, so there is always room to drag. keep: how much of it must stay even so.
 * "all" while you drag. "seen" when you let go: what is on screen then stays, so nothing jumps.
 */
function stretch(keep = "") {
  const b = allBoxes(), mat = $("mat"), d = $("desk"), side = isHalf() ? GAP : 60;
  const [w, h] = keep === "all" ? [mat.offsetWidth, mat.offsetHeight] : keep === "seen" ? [d.scrollLeft && d.scrollLeft + d.clientWidth, d.scrollTop && d.scrollTop + d.clientHeight] : [0, 0];
  mat.style.width = `max(100%, ${Math.ceil(Math.max(w, ...b.map((x) => x.x + x.w + side)))}px)`; mat.style.height = `max(100%, ${Math.ceil(Math.max(h, ...b.map((x) => x.y + x.h + 60)))}px)`;
}
/** Coming to the front is not moving, so it doesn't fix the arrangement beside a chat. */
const raised = () => { if (!isHalf() || page().windows.some((w) => w.half)) savePage(); };
const moved = (final) => { keepHalf(); savePage(final); stretch(final ? "seen" : "all"); };

/* ---------- the selected window ---------- */
function select(id) { selected = open.has(id) ? id : ""; for (const [k, w] of open) w.root.classList.toggle("selected", k === selected); }
/** Follows what you use. A click on the board, the library or an empty place selects nothing. */
function follow(e) {
  if (!(e.target instanceof Element) || e.target.closest("dialog")) return;
  const root = e.target.closest(".win");
  select([...open].find(([, w]) => w.close && w.root === root)?.[0] || "");
}
/** Escape: takes the selected window off the page. For 5 seconds it can come back, in the same place and size. */
function closeSelected() {
  const id = selected, has = open.get(id); if (!has) return false;
  const w = has.thing, on = current, how = shownAs.get(id), name = titleOf(state.items.get(w.item));
  has.close(); focus(); // the cursor may have been in the window that is gone
  if (state.items.has(w.item)) offerBack(name, " was closed. It is still in your library.", () => {
    const p = state.pages.get(on);
    if (!state.items.has(w.item)) return toast("It has been deleted.");
    if (!p || p.windows.some((x) => x.item === w.item)) return openItem(w.item);
    p.windows.push(w); save("page", p); shownAs.set(id, how);
    if (current !== on) showPage(on); else drawPage();
    select(id); flash(id);
  });
  return true;
}
export function startSelecting() {
  document.addEventListener("pointerdown", follow, true); document.addEventListener("focusin", follow);
  closesSelected(closeSelected);
}

/* ---------- windows ---------- */
const closeButton = (what, onclick) => el("button", { type: "button", class: "plain", textContent: "×", tip: what, "aria-label": what, onclick });
const getButton = (item) => iconButton("download", "Download as MD file", () => downloadItem(item()), { class: "plain" });
const CLOSE = "Close. It stays in the library";

/** Asks first. Then it is gone from the library and from every page. */
async function deleteItem(item) {
  if (!await confirm(`Delete “${titleOf(item)}”?`, "It is removed from the library and from every page. This can't be undone.", "Delete")) return;
  for (const p of state.pages.values()) if (p.windows.some((w) => w.item === item.id)) { p.windows = p.windows.filter((w) => w.item !== item.id); save("page", p); }
  await remove("item", item.id); onItemChanged(item.id); drawPage(); toast("Deleted.");
}
export { deleteItem };

function takeOff(w) { shownAs.delete(w.id); page().windows = page().windows.filter((x) => x !== w); savePage(); drawPage(); }

function boardWindow(w) {
  const win = floatingWindow({ at: () => boxOf(w), name: "Kanban board", className: "win-board", minW: 260, minH: 180, toFront, raised, changed: moved,
    header: [el("strong", { textContent: "Kanban board" }), el("span", { class: "grow" }), closeButton("Take the board off this page", () => takeOff(w))], body: [board()] });
  return { ...win, refresh: win.place };
}

function itemWindow(w) {
  const item = () => state.items.get(w.item);
  if (!item()) return null;
  const isPrompt = item().kind === "prompt";
  const title = el("input", { class: "win-title", value: item().title, "aria-label": "Title", oninput: () => { const i = item(); i.title = title.value; i.updatedAt = Date.now(); save("item", i, { wait: true }); changed(i.id, w.id); } });
  const text = el("textarea", { class: "note-text", value: item().body, spellcheck: true, "aria-label": "Text", placeholder: isPrompt ? "Write the prompt" : "Write a note, or paste a diagram" });
  const view = viewerFrame(item().body, () => { win.front(); select(w.id); });
  const modes = el("div", { class: "modes", role: "group", "aria-label": "How to show it" });
  const body = el("div", { class: "item-body" });
  let timer = 0, shown = "";
  text.addEventListener("input", () => {
    const i = item(); i.body = text.value; i.updatedAt = Date.now(); save("item", i, { wait: true });
    clearTimeout(timer); timer = setTimeout(() => { layout(); changed(i.id, w.id); }, 400);
  });
  if (!shownAs.has(w.id)) shownAs.set(w.id, opensAs(item()));
  const mode = () => shownAs.get(w.id);
  function layout() {
    const m = mode(), beside = m === "edit" && holdsDiagram(item().body) && boxOf(w).w >= 620;
    for (const b of modes.children) b.setAttribute("aria-pressed", String(b.value === m));
    const next = `${m}${beside}`;
    if (next !== shown) { shown = next; body.className = `item-body${beside ? " beside" : ""}`; body.replaceChildren(...(m === "view" ? [view.frame] : beside ? [text, view.frame] : [text])); }
    if (view.frame.isConnected || m === "view" || beside) view.update(item().body);
  }
  const show = (value) => { shownAs.set(w.id, value); rememberView(item(), value); layout(); if (value === "edit") text.focus(); };
  modes.append(...[["view", "View", "Show it formatted"], ["edit", "Edit", "Change the text"]].map(([value, label, tip]) => el("button", { type: "button", value, textContent: label, tip, onclick: () => show(value) })));
  const win = floatingWindow({ at: () => boxOf(w), name: item().title || "Untitled", className: isPrompt ? "win-prompt" : "win-note", toFront, raised,
    changed: (final) => { moved(final); if (final) layout(); },
    header: [title, el("span", { class: "grow" }), modes,
      getButton(item), iconButton("trash", "Delete for good", () => deleteItem(item()), { class: "plain" }), closeButton(CLOSE, () => takeOff(w))], body: [body] });
  layout();
  return { ...win, show, close: () => takeOff(w), refresh() {
    const i = item(); if (!i) return;
    if (document.activeElement !== title) title.value = i.title;
    if (document.activeElement !== text && text.value !== i.body) text.value = i.body;
    layout(); win.place();
  } };
}

function stickyWindow(w) {
  const item = () => state.items.get(w.item);
  const text = el("textarea", { value: item().body, "aria-label": "Sticky note text", placeholder: "Jot something down", oninput: () => { const i = item(); i.body = text.value; i.updatedAt = Date.now(); save("item", i, { wait: true }); changed(i.id, w.id); } });
  const colors = el("div", { class: "colors", role: "group", "aria-label": "Color" }, COLORS.map((c) => el("button", { type: "button", class: `dot ${c}`, value: c, tip: `Make it ${c}`, "aria-label": c, onclick: () => { const i = item(); i.color = c; save("item", i); refresh(); changed(i.id, w.id); } })));
  const close = async () => { const i = item(); takeOff(w); if (i && !i.body.trim() && !i.title && ![...state.pages.values()].some((p) => p.windows.some((x) => x.item === i.id))) { await remove("item", i.id); onItemChanged(i.id); } };
  const win = floatingWindow({ at: () => boxOf(w), name: "Sticky note", className: "win-sticky", minW: 160, minH: 100, toFront, raised, changed: moved,
    header: [colors, el("span", { class: "grow" }), getButton(item), closeButton(CLOSE, close)], body: [text] });
  function refresh() {
    const i = item(); if (!i) return;
    if (document.activeElement !== text && text.value !== i.body) text.value = i.body;
    win.root.dataset.color = i.color; for (const b of colors.children) b.setAttribute("aria-pressed", String(b.value === i.color));
    win.place();
  }
  refresh();
  return { ...win, refresh, close };
}

/** show: the library tab to turn to, if any. */
let onItemChanged = (_id, _show) => {};
export const whenItemChanged = (fn) => { onItemChanged = fn; };
/** An item changed: update the library, and any other window that shows the same item. */
function changed(itemId, from) { onItemChanged(itemId); for (const w of page().windows) if (w.item === itemId && w.id !== from) open.get(w.id)?.refresh?.(); }

/* ---------- adding ---------- */
/** Puts something new on the page, in the arrangement you are looking at, and finds it a place in the other one too. */
function addWindow(w, width, height, at, how) {
  const list = page().windows, spot = { ...freeSpot(width, height, list), ...(isHalf() ? {} : at) }, frozen = list.some((x) => x.half);
  const made = { id: newId(), ...w, ...spot };
  if (isHalf() && (frozen || at)) { keepHalf(); made.half = { ...freeSpot(Math.min(width, $("desk").clientWidth - 2 * GAP), height, list.map(boxOf)), ...at }; }
  list.push(made); if (how) shownAs.set(made.id, how);
  savePage(); drawPage();
  return made;
}
/** An empty place on the part of the desk you can see. If there is none, a step down from the last window. */
function freeSpot(w, h, taken) {
  const d = $("desk"), z = Math.max(0, ...taken.map((b) => b.z)) + 1, left = d.scrollLeft, up = d.scrollTop, r = (v) => Math.round(v / 10) * 10;
  for (let y = up + 20; y + h <= up + d.clientHeight; y += 20) for (let x = left + 20; x + w <= left + d.clientWidth; x += 20)
    if (!taken.some((b) => x < b.x + b.w + 10 && x + w + 10 > b.x && y < b.y + b.h + 10 && y + h + 10 > b.y)) return { x: r(x), y: r(y), w, h, z };
  let x = left + 40, y = up + 40;
  while (taken.some((b) => Math.abs(b.x - x) < 25 && Math.abs(b.y - y) < 25)) { x += 30; y += 30; }
  return { x: r(x), y: r(y), w, h, z };
}
export function addBoard() { if (!page().windows.some((w) => w.type === "board")) flash(addWindow({ type: "board", item: "" }, 820, 420).id); }

/** how: "view" or "edit", when it shouldn't open the usual way. */
export function openItem(id, at, how) {
  const item = state.items.get(id); if (!item) return null;
  if (how) rememberView(item, how);
  const has = page().windows.find((w) => w.item === id);
  if (has) { const b = boxOf(has); b.z = toFront(b.z); if (at) { Object.assign(b, at); moved(true); } else raised(); drawPage(); if (how) open.get(has.id)?.show?.(how); select(has.id); flash(has.id); return has; }
  const size = item.kind === "sticky" ? [220, 170] : holdsDiagram(item.body) ? [640, 440] : [400, 300];
  const made = addWindow({ type: "item", item: id }, ...size, at, how);
  select(made.id); flash(made.id);
  return made;
}
function flash(id) { const r = open.get(id)?.root; if (!r) return; r.scrollIntoView({ block: "nearest", inline: "nearest" }); r.classList.remove("flash"); void r.offsetWidth; r.classList.add("flash"); }

export function newItem(kind, { title = "", body = "", folder = "", color, diagram } = {}) {
  const first = Math.min(0, ...[...state.items.values()].map((i) => i.order));
  const item = { id: newId(), kind, folder, title: title || { prompt: "New prompt", note: "New note", sticky: "" }[kind], body, order: first - 1, updatedAt: Date.now(), ...(diagram && { diagram: true }), ...(kind === "sticky" ? { color: color || COLORS[0] } : { view: false }) };
  save("item", item);
  onItemChanged(item.id);
  return item;
}
export function addNote(kind = "note") { open.get(openItem(newItem(kind).id).id)?.root.querySelector(".win-title")?.select(); }
export function addSticky() { open.get(openItem(newItem("sticky", { color: COLORS[page().windows.filter(isSticky).length % COLORS.length] }).id).id)?.root.querySelector("textarea").focus(); }

/** The edit icon in the library: opens it as text, with the cursor in it. */
export function editItem(id) { open.get(openItem(id, undefined, "edit")?.id)?.root.querySelector(".note-text")?.focus(); }

/** A folder shows up under every tab that has something in it. An empty one stays under the tab where it was made. */
export function foldersFor(kind) {
  const holds = new Map(); for (const i of state.items.values()) if (i.folder) holds.set(i.folder, (holds.get(i.folder) || new Set()).add(kindOf(i)));
  return inOrder(state.folders).filter((f) => holds.get(f.id)?.has(kind) || (f.kind === kind && !holds.has(f.id)));
}
const folderChoice = (kind, now = "") => el("select", {}, el("option", { value: "", textContent: "No folder" }), foldersFor(kind).map((f) => el("option", { value: f.id, textContent: f.name, selected: f.id === now })));
export { folderChoice };

export async function pasteDiagram() {
  const preview = viewerFrame("Paste a diagram on the left. It is drawn here as you go.");
  const title = el("input", { placeholder: "Named for you if left empty" }), folder = folderChoice("diagram");
  let timer = 0;
  const text = el("textarea", { class: "paste", required: true, placeholder: "Paste here: Mermaid code, a diagram drawn with characters, SVG code, or a whole answer that contains them", oninput: () => { clearTimeout(timer); timer = setTimeout(() => preview.update(text.value), 300); } });
  const done = await dialog("Paste a diagram", [el("div", { class: "split" }, text, preview.frame), el("div", { class: "row" }, field("Title", title), field("Folder", folder))], [["Cancel", null], ["Save and open", "yes", "primary"]], { wide: true, onOpen: () => text.focus() });
  if (done !== "yes" || !text.value.trim()) return;
  const item = newItem("note", { title: title.value.trim() || DiagramSource.titleFor(text.value), body: text.value, folder: folder.value, diagram: holdsDiagram(text.value) });
  openItem(item.id);
  onItemChanged(item.id, kindOf(item)); // the library shows where it went
  toast(kindOf(item) === "diagram" ? "Saved in the library, under Diagrams." : "Saved in the library, under Notes: no diagram was found in it.");
}

/* ---------- pages ---------- */
export async function newPage() {
  const title = el("input", { value: `Page ${state.pages.size + 1}`, required: true });
  const withBoard = el("input", { type: "checkbox" });
  const items = inOrder(state.items);
  const picks = items.map((i) => el("input", { type: "checkbox", value: i.id }));
  const done = await dialog("New page", [
    field("Name", title),
    el("p", { class: "soft", textContent: "What should be on it? You can add and remove things later." }),
    el("div", { class: "picks" }, el("label", { class: "check" }, withBoard, "Kanban board"), items.map((i, n) => el("label", { class: "check" }, picks[n], titleOf(i), el("span", { class: "soft", textContent: KINDS[kindOf(i)].one }))))
  ], [["Cancel", null], ["Create page", "yes", "primary"]], { onOpen: () => title.select() });
  if (done !== "yes") return;
  const p = { id: newId(), title: title.value.trim() || "Page", order: Math.max(0, ...[...state.pages.values()].map((x) => x.order)) + 1, windows: [] };
  const box = { x: 20, y: 20, w: 420, h: 320, z: 1 };
  if (withBoard.checked) p.windows.push({ id: newId(), type: "board", item: "", ...box });
  for (const c of picks) if (c.checked) p.windows.push({ id: newId(), type: "item", item: c.value, ...box });
  save("page", p); showPage(p.id); tidy();
}

export async function editPage() {
  const p = page(), title = el("input", { value: p.title, required: true });
  const buttons = [["Cancel", null], ["Save", "save", "primary"]];
  if (state.pages.size > 1) buttons.unshift(["Delete page", "delete", "danger"]);
  const done = await dialog("Page", [field("Name", title)], buttons, { onOpen: () => title.select() });
  if (done === "save") { p.title = title.value.trim() || p.title; save("page", p); drawTabs(); }
  if (done === "delete" && await confirm(`Delete the page “${p.title}”?`, "What is on it stays in the library.", "Delete page")) {
    await remove("page", p.id); showPage(""); toast("Page deleted.");
  }
}

/** Lays the windows out in rows that fit the screen. The board gets a full row. Sticky notes stay where you stuck them. */
export function tidy() {
  if (isHalf()) { for (const w of page().windows) delete w.half; savePage(); return rearrange(); }
  const list = page().windows.filter((w) => !isSticky(w)); if (!list.length) return;
  const gap = 20, W = Math.max(500, Math.floor(($("desk").clientWidth - gap) / 10) * 10), H = $("desk").clientHeight;
  const rest = list.filter((w) => w.type !== "board"), brd = list.find((w) => w.type === "board");
  const cols = Math.min(rest.length, W < 700 ? 1 : rest.length > 4 ? 3 : 2) || 1, rows = Math.ceil(rest.length / cols);
  const r = (v) => Math.floor(v / 10) * 10;
  let y = gap;
  if (brd) { const h = rest.length ? r(Math.max(260, Math.min(420, H * 0.48))) : r(Math.max(300, H - 2 * gap)); Object.assign(brd, { x: gap, y, w: W - gap, h }); y += h + gap; }
  const w = r((W - gap * cols) / cols), h = r(Math.max(260, rows ? (H - y - gap * rows) / rows : 0));
  rest.forEach((x, i) => Object.assign(x, { x: gap + (i % cols) * (w + gap), y: y + Math.floor(i / cols) * (h + gap), w, h }));
  savePage(); drawPage();
}
