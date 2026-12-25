/**
 * lib/store.js: everything that is saved, in one place.
 *
 * Every thing has its own storage key, so two dashboards open at once can't wipe each other's work:
 *   settings            alerts, sounds, theme, colors
 *   logo                { dark, light }                                             pictures, as data: addresses
 *   folder:<id>         { id, kind, name, order, open, fav }                        kind is "note", "diagram", "prompt" or "sticky"
 *   item:<id>           { id, kind, folder, title, body, order, createdAt, updatedAt, fav, view, color, size, halfSize }
 *                       kind is "note", "prompt" or "sticky". Only a sticky note has a color. updatedAt is the last change of the title or text
 *                       view: true if a note or prompt was last shown in View. A diagram always starts there
 *                       size, halfSize: { w, h }, how large its window was last, on a full page and beside a chat
 *   widget:<id>         { id, name, url, icon, folder, ask, top, order }   a website you put on a page, or in the top row (top: true)
 *                       folder: where notes and diagrams added from it go. ask: whether to ask for that folder each time
 *   page:<id>           { id, title, order, windows: [{ id, type, item, x, y, w, h, z, half }] }   type is "board", "item" or "widget"
 *                       half: { x, y, w, h, z, full } is where it sits while a chat is open beside the page, once you have moved something
 *                       there. full: it filled the width, so it keeps filling it when the width changes
 * The chats on the board, and your temporary names for them, are not saved. background.js keeps those in Chrome's memory.
 */
export const DEFAULTS = {
  dnd: false, dndUntil: 0,
  quiet: true, quietStart: "23:00", quietEnd: "08:00",
  desktop: true, privateNotifications: false, volume: 0.75,
  sounds: { claudeDone: "soft_chime", codexDone: "warm_bell", geminiDone: "rising_chord", githubDone: "bright_steps", githubFailed: "low_fall", needsAttention: "double_ping", reminder: "sonar_pulse" },
  reminders: { on: true, every: 10, max: 5, attention: true, done: true },
  theme: "dark", sidebar: true,
  openIn: "beside", closeTip: true, // where Go to chat opens it, "beside" the board or in its own "tab"; the reminder how to close it there
  openWidgets: "beside", // the same choice for a widget
  github: "off", // "off", only Action "runs", or "all" GitHub tabs. Chrome's permission is a separate matter: see dashboard/access.js
  sort: { by: "own", newest: true, favorites: true }, // the library: your "own" order, or by the date it was "changed" or "created"
  newsSeen: "", // the version whose news you have opened in Help
  colors: Object.fromEntries(["dark", "light"].flatMap((t) => ["bg", "panel", "ink", "accent", "claude", "chatgpt", "gemini", "github"].map((c) => [`${t}-${c}`, ""]))) // "" means: as in theme.css
};
const KINDS = ["note", "diagram", "prompt", "sticky"];
const PICTURE = /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i;
export const COLORS = ["yellow", "green", "blue", "pink", "purple", "grey"];
const APP = "ai-session-command-center";
const MAX_THINGS = 5000;
export const SHAPE = 4; // the shape of what is saved, not the extension's version. Raise it only when a shape below changes

export const newId = () => crypto.randomUUID().slice(0, 13);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const str = (v, d = "") => (typeof v === "string" ? v : d);
const num = (v, d, lo = 0, hi = 20000) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const box = (b) => ({ x: num(b.x, 20), y: num(b.y, 20), w: num(b.w, 420, 160), h: num(b.h, 320, 100), z: num(b.z, 1, 0, 1e9) });
const okId = (v) => /^[\w-]{1,80}$/.test(v || "");
const size = (b) => (b && typeof b === "object" ? { w: num(b.w, 420, 160, 6000), h: num(b.h, 320, 80, 6000) } : null);

/**
 * The address of a widget, or "" if it can't be one. Only https: that rules out addresses that run code or open files, and pages
 * anyone on the network could change. No name and password in the address either.
 */
export function webAddress(text) {
  let t = str(text).trim(); if (!t || t.length > 2000 || /\s/.test(t)) return "";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t) || /^[\w.-]+:\d+(?:\/|$)/.test(t)) t = `https://${t}`;
  let url; try { url = new URL(t); } catch { return ""; }
  return url.protocol === "https:" && !url.username && !url.password && /^[^.]+(?:\.[^.]+)+$|^localhost$|^\[/.test(url.hostname) ? url.href : "";
}

/** Every value read from storage or a backup goes through here. Wrong types become defaults. Text is never shortened. */
export const clean = {
  settings(s) {
    s = obj(s);
    const out = structuredClone(DEFAULTS);
    for (const k of Object.keys(out)) {
      if (typeof out[k] === "object") { for (const j of Object.keys(out[k])) if (typeof obj(s[k])[j] === typeof out[k][j]) out[k][j] = s[k][j]; }
      else if (typeof s[k] === typeof out[k]) out[k] = s[k];
    }
    if (!["light", "dark"].includes(out.theme)) out.theme = "dark";
    for (const k of ["openIn", "openWidgets"]) if (!["beside", "tab"].includes(out[k])) out[k] = "beside";
    if (!["off", "runs", "all"].includes(out.github)) out.github = "off";
    if (!["own", "changed", "created"].includes(out.sort.by)) out.sort.by = "own";
    for (const k of ["quietStart", "quietEnd"]) if (!/^\d\d:\d\d$/.test(out[k])) out[k] = DEFAULTS[k];
    for (const k of Object.keys(out.colors)) if (!/^#[0-9a-f]{6}$/i.test(out.colors[k])) out.colors[k] = "";
    out.volume = num(out.volume, 0.75, 0, 1);
    out.reminders.every = num(out.reminders.every, 10, 1, 240); out.reminders.max = num(out.reminders.max, 5, 0, 50);
    return out;
  },
  logo: (l) => { l = obj(l); const p = (v) => (typeof v === "string" && v.length < 3_000_000 && PICTURE.test(v) ? v : ""); return { dark: p(l.dark), light: p(l.light) }; },
  folder: (f) => (okId(f?.id) ? { id: f.id, kind: KINDS.includes(f.kind) ? f.kind : "note", name: str(f.name) || "Folder", order: num(f.order, 0, -1e15, 1e15), open: f.open !== false, fav: f.fav === true } : null),
  item(i) {
    if (!okId(i?.id)) return null;
    const kind = ["prompt", "sticky"].includes(i.kind) ? i.kind : "note", updatedAt = num(i.updatedAt, 0, 0, 1e15);
    return {
      id: i.id, kind, folder: okId(i.folder) ? i.folder : "", title: str(i.title), body: str(i.body), order: num(i.order, 0, -1e15, 1e15),
      createdAt: num(i.createdAt, updatedAt, 0, 1e15), updatedAt, fav: i.fav === true, // version 1.0 didn't save when something was made: its last change is the closest there is
      ...(i.diagram === true && kind === "note" && { diagram: true }), ...(kind === "sticky" ? { color: COLORS.includes(i.color) ? i.color : COLORS[0] } : { view: i.view === true }),
      ...(size(i.size) && { size: size(i.size) }), ...(size(i.halfSize) && { halfSize: size(i.halfSize) })
    };
  },
  widget(w) {
    const url = okId(w?.id) ? webAddress(w.url) : ""; if (!url) return null;
    return { id: w.id, name: str(w.name).slice(0, 120) || new URL(url).hostname, url, icon: typeof w.icon === "string" && w.icon.length < 200_000 && /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(w.icon) ? w.icon : "",
      folder: okId(w.folder) ? w.folder : "", ask: w.ask !== false, top: w.top === true, order: num(w.order, 0, -1e15, 1e15) };
  },
  page: (p) => (okId(p?.id) ? {
    id: p.id, title: str(p.title) || "Page", order: num(p.order, 0, -1e15, 1e15),
    windows: (Array.isArray(p.windows) ? p.windows : []).filter((w) => okId(w?.id) && (w.type === "board" || (["item", "widget"].includes(w.type) && okId(w.item))))
      .map((w) => ({ id: w.id, type: w.type, item: w.type === "board" ? "" : w.item, ...box(w), ...(w.half && typeof w.half === "object" && { half: { ...box(w.half), ...(w.half.full === true && { full: true }) } }) }))
  } : null)
};

/**
 * Who saved this? "this version" | "nobody" (a new install) | "version 1.0", which upgrade() brings up to date | "another version".
 * The last one may not be written to. Guessing at another version's data is how notes get erased.
 */
export function savedBy(all) {
  if (all.schema === SHAPE) return "this version";
  if (all.schema === 3) return "version 1.0";
  const old = ["docs", "stickies", "prompts", "sessionMeta"].some((k) => k in all); // builds from before 1.0
  return all.schema === undefined && !old ? "nobody" : "another version";
}

/**
 * From version 1.0 (shape 3) to this one. Everything else version 1.0 saved is still read as it is: clean.* fills in what is new.
 * The board's place beside a chat goes, once: version 1.0 kept a width there that no longer fitted.
 */
function fromVersion10(page) { return { ...page, windows: (Array.isArray(page?.windows) ? page.windows : []).map((w) => { if (w?.type !== "board") return w; const { half: _old, ...rest } = w; return rest; }) }; }
/** Runs after an update, in the background or in the dashboard, whichever is first. The lock keeps the other one out meanwhile. */
export const upgrade = () => navigator.locks.request("upgrade", async () => {
  const all = await chrome.storage.local.get(null);
  if (savedBy(all) !== "version 1.0") return;
  const pages = Object.entries(all).filter(([k, p]) => k.startsWith("page:") && clean.page(p)?.windows.some((w) => w.type === "board" && w.half));
  await chrome.storage.local.set({ ...Object.fromEntries(pages.map(([k, p]) => [k, fromVersion10(p)])), schema: SHAPE });
});

const PLACES = { folder: "folders", item: "items", widget: "widgets", page: "pages" };
const SINGLE = ["settings", "logo"]; // there is one of each, under its own name

/** What the dashboard works with. Maps from id to thing. */
export const state = { settings: structuredClone(DEFAULTS), logo: { dark: "", light: "" }, folders: new Map(), items: new Map(), widgets: new Map(), pages: new Map() };
const listeners = new Set();
/** Called with (type, id) when something changed in another dashboard or in the background. */
export const onOutsideChange = (fn) => listeners.add(fn);
let onProblem = () => {};
export const onSaveProblem = (fn) => { onProblem = fn; };

const split = (key) => { const i = key.indexOf(":"); return i < 0 ? [key, ""] : [key.slice(0, i), key.slice(i + 1)]; };
function take(key, value) {
  const [type, id] = split(key);
  if (SINGLE.includes(key)) { state[key] = clean[key](value); return true; }
  const place = state[PLACES[type]];
  if (!place) return false;
  const good = value === undefined ? null : clean[type](value), old = place.get(id);
  if (!good) place.delete(id);
  else if (!old) place.set(id, good);
  else { // keep the same objects, so a window on screen is updated instead of rebuilt
    if (type === "page") good.windows = good.windows.map((w) => { const same = old.windows.find((o) => o.id === w.id && o.type === w.type && o.item === w.item); if (!same) return w; if (same.half && w.half) { delete same.half.full; w.half = Object.assign(same.half, w.half); } else if (!w.half) delete same.half; return Object.assign(same, w); });
    Object.assign(old, good);
  }
  return true;
}
/** Chrome hands things back with their fields in another order, so both sides are put in the same shape before comparing. */
const same = (type, a, b) => JSON.stringify(a && clean[type]?.(a)) === JSON.stringify(b && clean[type]?.(b));

async function readAll() { for (const [k, v] of Object.entries(await chrome.storage.local.get(null))) take(k, v); }
/** Right after installing, background.js is still writing the first page. This waits for it, so the two don't overwrite each other. */
export async function waitForFirstPage() {
  for (let i = 0; i < 30 && !state.pages.size && !(await chrome.storage.local.get("schema")).schema; i++) await new Promise((r) => setTimeout(r, 100));
  if (!state.pages.size) await readAll();
}
export async function load() {
  await readAll();
  chrome.storage.local.onChanged.addListener((changes) => {
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (pending.has(key)) continue; // you are typing here: your version wins and is saved in a moment
      const [type, id] = split(key);
      const mine = SINGLE.includes(key) ? state[key] : state[PLACES[type]]?.get(id);
      if (same(type, mine, newValue)) continue;
      if (take(key, newValue)) for (const fn of listeners) fn(type, id);
    }
  });
  addEventListener("pagehide", flush);
}

/* ---------- saving ---------- */
const pending = new Map(); // key -> timer
const valueOf = (key) => { const [type, id] = split(key); return SINGLE.includes(key) ? state[key] : state[PLACES[type]].get(id); };
async function write(key) {
  clearTimeout(pending.get(key)); pending.delete(key);
  const value = valueOf(key);
  if (value === undefined) return;
  try { await chrome.storage.local.set({ [key]: value }); }
  catch { onProblem("Not saved: Chrome's storage for this extension is full. Download a backup in Settings, then delete some notes."); }
}
export function flush() { for (const key of [...pending.keys()]) write(key); }

/** Saves one thing. wait: true while typing or dragging, so it saves a moment after you stop. */
export function save(type, thing, { wait = false } = {}) {
  const single = SINGLE.includes(type), key = single ? type : `${type}:${thing.id}`;
  if (single) state[type] = thing; else state[PLACES[type]].set(thing.id, thing);
  clearTimeout(pending.get(key));
  if (!wait) return write(key);
  pending.set(key, setTimeout(() => write(key), 300));
}
export async function remove(type, id) {
  const key = `${type}:${id}`;
  clearTimeout(pending.get(key)); pending.delete(key);
  state[PLACES[type]].delete(id);
  await chrome.storage.local.remove(key);
}

export const inOrder = (map) => [...map.values()].sort((a, b) => a.order - b.order || String(a.id).localeCompare(String(b.id)));

/* ---------- backup ---------- */
export function makeBackup() {
  const { settings, logo, folders, items, widgets, pages } = state;
  return { app: APP, format: SHAPE, savedAt: new Date().toISOString(), settings, logo, folders: [...folders.values()], items: [...items.values()], widgets: [...widgets.values()], pages: [...pages.values()] };
}

/** Turns a backup file into storage entries, or throws a sentence saying what is wrong. Nothing is cut short to make it fit. */
export function readBackup(raw) {
  if (raw?.app !== APP) throw new Error("That file isn't a Command Center backup.");
  const old = raw.format === 3; // a backup made with version 1.0
  if (raw.format !== SHAPE && !old) throw new Error(raw.format > SHAPE ? "That backup comes from a newer version of the extension. Nothing was changed." : "That backup is too old for this version. Nothing was changed.");
  const out = { settings: clean.settings(raw.settings) };
  if (raw.logo) out.logo = clean.logo(raw.logo);
  for (const type of ["folder", "item", "widget", "page"]) {
    const list = old && type === "widget" ? [] : raw[PLACES[type]];
    if (!Array.isArray(list) || list.length > MAX_THINGS) throw new Error("The backup is damaged, so nothing was changed.");
    for (const x of list) {
      const good = clean[type](old && type === "page" ? fromVersion10(x) : x);
      if (!good) throw new Error("The backup holds something that can't be read, so nothing was changed.");
      out[`${type}:${good.id}`] = good;
    }
  }
  return out;
}

/** Replaces what is saved. The new things are written first, so a failure leaves the old ones in place. */
export async function replaceAll(entries) {
  const old = Object.keys(await chrome.storage.local.get(null));
  await chrome.storage.local.set({ ...entries, schema: SHAPE });
  await chrome.storage.local.remove(old.filter((k) => !(k in entries) && k !== "schema"));
}

/* ---------- a new install ---------- */
/** What a new install starts with. */
export function firstPage(order = 0) {
  const now = Date.now();
  const diagram = { id: "example-diagram", kind: "note", folder: "", title: "Example diagram", order: order + 1, createdAt: now, updatedAt: now, fav: false, view: false,
    body: 'flowchart LR\n  A[Paste a diagram from an AI chat] --> B{Mermaid, text or SVG?}\n  B -->|Any of them| C["Drawn here, safely"]\n  C --> D[(Saved in your library)]' };
  const prompt = { id: "example-prompt", kind: "prompt", folder: "", title: "Ask an AI for a diagram", order: order + 2, createdAt: now, updatedAt: now, fav: false, view: false,
    body: "Draw this as a Mermaid flowchart inside one ```mermaid code block. Put every label that contains brackets, quotes or slashes in double quotes." };
  const page = { id: "main", title: "Desk", order: 1, windows: [
    { id: "w-board", type: "board", item: "", x: 20, y: 20, w: 820, h: 440, z: 1 },
    { id: "w-example", type: "item", item: diagram.id, x: 20, y: 480, w: 820, h: 260, z: 2 }
  ] };
  return { [`item:${diagram.id}`]: diagram, [`item:${prompt.id}`]: prompt, [`page:${page.id}`]: page };
}
