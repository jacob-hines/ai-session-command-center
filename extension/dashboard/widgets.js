/**
 * dashboard/widgets.js: widgets. A widget opens a website you chose beside the page, or in a tab of its own, and saves notes and
 * diagrams into its folder. It lies on a page (see widgetWindow() in pages.js), or in the top row next to the pages.
 *
 * The site itself is always an ordinary tab. It is never shown inside this page, and the extension can't see into it.
 */
import { $, el, icon, iconButton, dialog, confirm, field, menu, toast, pastMiddle } from "./ui.js";
import { state, save, remove, newId, inOrder, webAddress } from "../lib/store.js";
import { beside } from "./beside.js";
import { ICONS, has, ask } from "./access.js";
import { openPaste } from "./files.js";
import { pasteDiagram, drawPage, putWidgetOnPage, takeWidgetOffPages } from "./pages.js";
import { drawLibrary } from "./library.js";
export const WIDGET = "text/x-aiscc-widget";

let tabs = {}; // widget -> the tab it opened. background.js keeps this in Chrome's memory
const tell = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false }));
/** Its site is beside the page right now. */
const isOpen = (id) => beside() > 0 && tabs[id] === beside();

/* ---------- its icon ---------- */
/** The site's own icon as a small picture, read from what Chrome already has. Nothing is fetched from the internet. */
async function iconOf(url) {
  const img = new Image(); img.src = `${chrome.runtime.getURL("/_favicon/")}?pageUrl=${encodeURIComponent(url)}&size=64`;
  await img.decode();
  const c = document.createElement("canvas"); c.width = c.height = 64; c.getContext("2d").drawImage(img, 0, 0, 64, 64);
  return c.toDataURL("image/png");
}
/** Chrome knows an icon only after you visited the site. Until then it gives a grey globe, and the widget shows a letter instead. */
async function refreshIcon(id) {
  const w = state.widgets.get(id); if (!w || !(await has(ICONS))) return;
  try {
    const [pic, none] = [await iconOf(w.url), await iconOf("https://no-such-site.invalid/")];
    if (pic === none || pic === w.icon) return;
    w.icon = pic; save("widget", w); redraw();
  } catch { /* the letter stays */ }
}
const siteIcon = (w) => el("span", { class: "site-icon", "aria-hidden": "true" }, w.icon ? el("img", { src: w.icon, alt: "" }) : ([...w.name][0] || "?").toUpperCase());

/* ---------- opening ---------- */
export async function pressWidget(id) {
  if (isOpen(id)) return tell({ type: "PUT_BACK" });
  const r = await tell({ type: "OPEN_WIDGET", id, beside: state.settings.openWidgets === "beside" });
  if (!r?.ok) return toast("Chrome couldn't open that website.");
  for (const wait of [2500, 8000]) setTimeout(() => refreshIcon(id), wait); // by then the page has shown its icon
}

/* ---------- a folder for what you add from it ---------- */
/** The folder's id, "" for no folder, or null if you cancelled. Asks until you tick "Don't ask again". */
async function folderFor(w, kind) {
  if (!w.ask && (!w.folder || state.folders.has(w.folder))) return w.folder;
  const folders = inOrder(state.folders), now = state.folders.get(w.folder) || folders.find((f) => f.name.toLowerCase() === w.name.toLowerCase());
  const pick = el("select", {}, folders.map((f) => el("option", { value: f.id, textContent: f.name, selected: f === now })), el("option", { value: "+", textContent: "New folder…", selected: !now }), el("option", { value: "", textContent: "No folder" }));
  const name = el("input", { value: w.name, "aria-label": "Name of the new folder" }), named = field("Name of the new folder", name), never = el("input", { type: "checkbox" });
  const show = () => { named.hidden = pick.value !== "+"; }; pick.addEventListener("change", show); show();
  const done = await dialog("Where should this go?", [el("p", { class: "soft", textContent: `Notes and diagrams you add from ${w.name} are saved in this library folder. You can change it later with the widget's pencil.` }), field("Folder", pick), named, el("label", { class: "check" }, never, "Don't ask again for this widget")], [["Cancel", null], ["Continue", "yes", "primary"]], { onOpen: () => pick.focus() });
  if (done !== "yes") return null;
  let id = pick.value;
  if (id === "+") { const f = newFolder(name.value.trim() || w.name, kind); id = f.id; }
  w.folder = id; w.ask = !never.checked; save("widget", w);
  return id;
}
export function newFolder(name, kind) {
  const f = { id: newId(), kind, name, order: Math.max(0, ...[...state.folders.values()].map((x) => x.order)) + 1, open: true, fav: false };
  save("folder", f); drawLibrary();
  return f;
}
export async function addFrom(id, kind) {
  const w = state.widgets.get(id); if (!w) return;
  const folder = await folderFor(w, kind); if (folder === null) return;
  if (kind === "diagram") pasteDiagram({ folder }); else openPaste(w.name, { into: { folder, name: state.folders.get(folder)?.name || "" } });
}

/* ---------- making and changing one ---------- */
/** "dash.cloudflare.com" becomes "Cloudflare". Only a suggestion: you can type over it. */
function nameFor(url) { const p = new URL(url).hostname.replace(/^www\./, "").split("."); const n = p.length > 2 && p.at(-2).length <= 3 ? p.at(-3) : p.at(-2) || p[0]; return n.charAt(0).toUpperCase() + n.slice(1); }
const SECRET = /(?:^|[?&#;/_-])(?:[a-z_-]*(?:token|secret|passw(?:or)?d|api[_-]?key|access[_-]?key|signature|sig|session(?:id)?|auth|code|key))=[^&#]{6,}/i;

function form(w) {
  const url = el("input", { value: w?.url || "", required: true, placeholder: "dash.example.com", spellcheck: false, autocomplete: "off" }), name = el("input", { value: w?.name || "", placeholder: "Named after the site if left empty" });
  const warn = el("p", { class: "warn", role: "status" });
  const check = () => {
    const good = webAddress(url.value), bare = url.value.trim();
    url.setCustomValidity(good || !bare ? "" : /^http:/i.test(bare) ? "Only addresses that start with https:// can be a widget. An http page can be changed on its way to you." : /@/.test(bare) ? "Leave the name and password out of the address. Sign in on the site itself." : "That isn't a web address. Copy it from the site's address bar.");
    warn.textContent = good && SECRET.test(good) ? "This address seems to hold a key or a sign-in code. It would be saved unencrypted, and be in your backups. Use the site's plain address if you can." : "";
    if (good && !name.value) name.placeholder = nameFor(good);
  };
  url.addEventListener("input", check); check();
  return { url, name, warn, read: () => ({ url: webAddress(url.value), name: name.value.trim() || (webAddress(url.value) && nameFor(webAddress(url.value))) }) };
}

export async function newWidget() {
  const f = form(), known = await has(ICONS), wanted = el("input", { type: "checkbox", checked: true });
  let top = false; const places = halves([["On this page", false], ["In the top row", true]], () => top, (v) => { top = v; });
  const done = await dialog("New widget", [
    el("p", { class: "soft", textContent: "A widget opens a website beside this page with one click. The site is an ordinary tab, with your own sign-in. The extension can't see into it." }),
    el("div", { class: "address-field" }, field("Address", f.url)), f.warn, field("Name", f.name),
    known ? null : el("label", { class: "check" }, wanted, "Show the site's own icon. Chrome asks you once if that is all right."),
    el("div", { class: "row" }, el("span", { class: "soft", textContent: "Put it" }), places)
  ].filter(Boolean), [["Cancel", null], ["Add widget", "yes", "primary"]], { onOpen: () => f.url.focus() });
  if (done !== "yes") return;
  if (!known && wanted.checked) await ask(ICONS); // straight after the click, or Chrome won't show its question
  const { url, name } = f.read(); if (!url) return;
  const w = { id: newId(), name, url, icon: "", folder: "", ask: true, top, order: Math.max(0, ...[...state.widgets.values()].map((x) => x.order)) + 1 };
  save("widget", w);
  if (top) drawWidgets(); else putWidgetOnPage(w.id);
  refreshIcon(w.id);
}

export async function editWidget(id) {
  const w = state.widgets.get(id); if (!w) return;
  const f = form(w), folders = inOrder(state.folders), known = await has(ICONS), wanted = el("input", { type: "checkbox" });
  const pick = el("select", {}, el("option", { value: "?", textContent: "Ask me each time", selected: w.ask }), folders.map((x) => el("option", { value: x.id, textContent: x.name, selected: !w.ask && x.id === w.folder })), el("option", { value: "", textContent: "No folder", selected: !w.ask && !state.folders.has(w.folder) }));
  let top = w.top; const places = halves([["On this page", false], ["In the top row", true]], () => top, (v) => { top = v; });
  const done = await dialog("Widget", [field("Name", f.name), el("div", { class: "address-field" }, field("Address", f.url)), f.warn, field("Notes and diagrams you add from it go to", pick),
    known ? null : el("label", { class: "check" }, wanted, "Show the site's own icon. Chrome asks you once if that is all right."),
    el("div", { class: "row" }, el("span", { class: "soft", textContent: "Keep it" }), places)
  ].filter(Boolean), [["Remove widget", "delete", "danger"], ["Cancel", null], ["Save", "save", "primary"]], { onOpen: () => f.name.select() });
  if (done === "delete") return removeWidget(id);
  if (done !== "save") return;
  if (!known && wanted.checked) await ask(ICONS);
  const { url, name } = f.read(); if (!url) return;
  if (url !== w.url) { w.icon = ""; tell({ type: "FORGET_WIDGET", id }); } // its next click opens the new address
  Object.assign(w, { url, name, ask: pick.value === "?", folder: pick.value === "?" ? w.folder : pick.value }); save("widget", w);
  if (top !== w.top) moveWidget(id, top); else redraw();
  refreshIcon(id);
}

export async function removeWidget(id) {
  const w = state.widgets.get(id); if (!w) return;
  if (!await confirm(`Remove the widget “${w.name}”?`, "The website isn't affected, and what you saved from it stays in the library.", "Remove")) return;
  tell({ type: "FORGET_WIDGET", id }); await remove("widget", id); takeWidgetOffPages(id); drawWidgets();
}

/** To the top row, or onto the page you are looking at. at: where on the page. */
export function moveWidget(id, top, at) {
  const w = state.widgets.get(id); if (!w) return;
  if (top) { takeWidgetOffPages(id); if (!w.top) w.order = Math.max(0, ...[...state.widgets.values()].filter((x) => x.top).map((x) => x.order)) + 1; }
  w.top = top; save("widget", w);
  if (!top) putWidgetOnPage(id, at);
  drawWidgets();
}

/** Two buttons of which one is pressed. */
export function halves(choices, get, set) {
  const box = el("div", { class: "halves", role: "group" }), draw = () => { for (const [i, b] of [...box.children].entries()) b.setAttribute("aria-pressed", String(choices[i][1] === get())); };
  box.append(...choices.map(([words, value]) => el("button", { type: "button", textContent: words, onclick: () => { set(value); draw(); } }))); draw();
  return box;
}

/* ---------- on the page: the inside of its window ---------- */
/** head is what you drag and click, body holds the buttons. */
export function widgetFace(id) {
  const w = () => state.widgets.get(id), pic = el("span"), name = el("strong"), host = el("span"), goWords = el("span"), goIcon = el("span", { class: "go-icon" });
  const go = el("button", { type: "button", class: "go", onclick: () => pressWidget(id) }, goIcon, goWords);
  let drawn = "";
  return {
    head: [pic, el("span", { class: "widget-words" }, name, host)],
    body: [iconButton("noteAdd", "Add an MD file", () => addFrom(id, "note"), { class: "plain" }), iconButton("diagramAdd", "Add a diagram", () => addFrom(id, "diagram"), { class: "plain" }), iconButton("pencil", "Change or remove this widget", () => editWidget(id), { class: "plain" }), go],
    draw(root) {
      const x = w(); if (!x) return;
      const here = isOpen(id), tab = state.settings.openWidgets === "tab", now = JSON.stringify([x.name, x.url, x.icon, here, tab]);
      root.dataset.open = here ? "yes" : "no"; if (now === drawn) return; drawn = now;
      pic.replaceChildren(siteIcon(x)); name.textContent = x.name; host.textContent = new URL(x.url).host;
      goWords.textContent = here ? "Close" : "Open"; goIcon.replaceChildren(icon(here ? "close" : tab ? "fullTab" : "beside"));
      go.dataset.tip = here ? "Close it here. Its tab stays open" : tab ? "Open it in its own tab" : "Open it beside this page"; go.setAttribute("aria-label", `${goWords.textContent} ${x.name}`);
    }
  };
}

/* ---------- in the top row ---------- */
function more(id, anchor) {
  menu(anchor, [["noteAdd", "Add an MD file", () => addFrom(id, "note")], ["diagramAdd", "Add a diagram", () => addFrom(id, "diagram")], ["pencil", "Change or remove", () => editWidget(id)], ["toPage", "Move to this page", () => moveWidget(id, false)]], { label: state.widgets.get(id).name });
}
export function drawWidgets() {
  const list = inOrder(state.widgets).filter((w) => w.top);
  $("widgets").replaceChildren(...list.map((w) => {
    const here = isOpen(w.id);
    const down = el("button", { type: "button", class: "down", tip: "Add a note or diagram, change it, or move it", "aria-label": `More for ${w.name}`, "aria-haspopup": "menu", onclick: () => more(w.id, down) }, icon("down"));
    return el("div", { class: "top-widget", draggable: true, "data-id": w.id, "data-open": here ? "yes" : "no", oncontextmenu: (e) => { e.preventDefault(); more(w.id, down); },
      ondragstart: (e) => { e.dataTransfer.setData(WIDGET, w.id); e.dataTransfer.effectAllowed = "move"; },
      ondragover: (e) => { if (e.dataTransfer.types.includes(WIDGET)) e.preventDefault(); },
      ondrop: (e) => {
        const id = e.dataTransfer.getData(WIDGET), moved = state.widgets.get(id); if (!moved || id === w.id) return;
        e.preventDefault(); const next = list.filter((x) => x !== moved); next.splice(next.indexOf(w) + (pastMiddle(e, true) ? 1 : 0), 0, moved);
        next.forEach((x, i) => { x.order = i + 1; save("widget", x); }); drawWidgets();
      } },
    el("button", { type: "button", class: "name", tip: here ? "Close it here. Its tab stays open" : state.settings.openWidgets === "tab" ? "Open it in its own tab" : "Open it beside this page", "aria-pressed": String(here), onclick: () => pressWidget(w.id) }, siteIcon(w), el("span", { textContent: w.name })), down);
  }));
}
export function redraw() { drawWidgets(); drawPage(); }

export async function startWidgets() {
  ({ widgetTabs: tabs = {} } = await chrome.storage.session.get("widgetTabs"));
  chrome.storage.session.onChanged.addListener((c) => { if (c.widgetTabs) { tabs = c.widgetTabs.newValue || {}; redraw(); } });
  drawWidgets();
  for (const w of state.widgets.values()) if (!w.icon) refreshIcon(w.id);
}
