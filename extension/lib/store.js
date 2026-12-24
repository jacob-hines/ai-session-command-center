/**
 * lib/store.js: everything that is saved, in one place.
 *
 * Every thing has its own storage key, so two dashboards open at once can't wipe each other's work:
 *   settings            alerts, sounds, theme, colors
 *   logo                { dark, light }                                             pictures, as data: addresses
 *   folder:<id>         { id, kind, name, order, open }                             kind is "note", "diagram", "prompt" or "sticky"
 *   item:<id>           { id, kind, folder, title, body, order, updatedAt, view, color }  kind is "note", "prompt" or "sticky". Only a sticky note has a color
 *                       view: true if a note or prompt was last shown in View. A diagram always starts there
 *   page:<id>           { id, title, order, windows: [{ id, type, item, x, y, w, h, z, half }] }   type is "board" or "item"
 *                       half: { x, y, w, h, z } is where it sits while a chat is open beside the page, once you have moved something there
 * The chats on the board, and your temporary names for them, are not saved. background.js keeps those in Chrome's memory.
 */
export const DEFAULTS = {
  dnd: false, dndUntil: 0,
  quiet: true, quietStart: "23:00", quietEnd: "08:00",
  desktop: true, privateNotifications: false, volume: 0.75,
  sounds: { claudeDone: "soft_chime", codexDone: "warm_bell", geminiDone: "rising_chord", needsAttention: "double_ping", reminder: "sonar_pulse" },
  reminders: { on: true, every: 10, max: 5, attention: true, done: true },
  theme: "dark", sidebar: true,
  openIn: "beside", closeTip: true, // where Go to chat opens it, "beside" the board or in its own "tab"; the reminder how to close it there
  colors: Object.fromEntries(["dark", "light"].flatMap((t) => ["bg", "panel", "ink", "accent", "claude", "chatgpt", "gemini"].map((c) => [`${t}-${c}`, ""]))) // "" means: as in theme.css
};
const KINDS = ["note", "diagram", "prompt", "sticky"];
const PICTURE = /^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[a-z0-9+/=]+$/i;
export const COLORS = ["yellow", "green", "blue", "pink", "purple", "grey"];
const APP = "ai-session-command-center";
const MAX_THINGS = 5000;
export const SHAPE = 3; // the shape of what is saved, not the extension's version. Raise it only when a shape below changes

export const newId = () => crypto.randomUUID().slice(0, 13);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const str = (v, d = "") => (typeof v === "string" ? v : d);
const num = (v, d, lo = 0, hi = 20000) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const box = (b) => ({ x: num(b.x, 20), y: num(b.y, 20), w: num(b.w, 420, 160), h: num(b.h, 320, 100), z: num(b.z, 1, 0, 1e9) });
const okId = (v) => /^[\w-]{1,80}$/.test(v || "");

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
    if (!["beside", "tab"].includes(out.openIn)) out.openIn = "beside";
    for (const k of ["quietStart", "quietEnd"]) if (!/^\d\d:\d\d$/.test(out[k])) out[k] = DEFAULTS[k];
    for (const k of Object.keys(out.colors)) if (!/^#[0-9a-f]{6}$/i.test(out.colors[k])) out.colors[k] = "";
    out.volume = num(out.volume, 0.75, 0, 1);
    out.reminders.every = num(out.reminders.every, 10, 1, 240); out.reminders.max = num(out.reminders.max, 5, 0, 50);
    return out;
  },
  logo: (l) => { l = obj(l); const p = (v) => (typeof v === "string" && v.length < 3_000_000 && PICTURE.test(v) ? v : ""); return { dark: p(l.dark), light: p(l.light) }; },
  folder: (f) => (okId(f?.id) ? { id: f.id, kind: KINDS.includes(f.kind) ? f.kind : "note", name: str(f.name) || "Folder", order: num(f.order, 0, -1e15, 1e15), open: f.open !== false } : null),
  item: (i) => (okId(i?.id) ? { id: i.id, kind: ["prompt", "sticky"].includes(i.kind) ? i.kind : "note", folder: okId(i.folder) ? i.folder : "", title: str(i.title), body: str(i.body), order: num(i.order, 0, -1e15, 1e15), updatedAt: num(i.updatedAt, 0, 0, 1e15), ...(i.diagram === true && !["prompt", "sticky"].includes(i.kind) && { diagram: true }), ...(i.kind === "sticky" ? { color: COLORS.includes(i.color) ? i.color : COLORS[0] } : { view: i.view === true }) } : null),
  page: (p) => (okId(p?.id) ? {
    id: p.id, title: str(p.title) || "Page", order: num(p.order, 0, -1e15, 1e15),
    windows: (Array.isArray(p.windows) ? p.windows : []).filter((w) => okId(w?.id) && (w.type === "board" || (w.type === "item" && okId(w.item))))
      .map((w) => ({ id: w.id, type: w.type, item: w.type === "item" ? w.item : "", ...box(w), ...(w.half && typeof w.half === "object" && { half: box(w.half) }) }))
  } : null)
};

/**
 * Who saved this? "this version" | "nobody" (a new install) | "another version".
 * Only the first two may be written to. Guessing at another version's data is how notes get erased.
 */
export function savedBy(all) {
  if (all.schema === SHAPE) return "this version";
  const old = ["docs", "stickies", "prompts", "sessionMeta"].some((k) => k in all); // builds from before 1.0
  return all.schema === undefined && !old ? "nobody" : "another version";
}

const PLACES = { folder: "folders", item: "items", page: "pages" };
const SINGLE = ["settings", "logo"]; // there is one of each, under its own name

/** What the dashboard works with. Maps from id to thing. */
export const state = { settings: structuredClone(DEFAULTS), logo: { dark: "", light: "" }, folders: new Map(), items: new Map(), pages: new Map() };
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
    if (type === "page") good.windows = good.windows.map((w) => { const same = old.windows.find((o) => o.id === w.id && o.type === w.type && o.item === w.item); if (!same) return w; if (same.half && w.half) w.half = Object.assign(same.half, w.half); else if (!w.half) delete same.half; return Object.assign(same, w); });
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
  const { settings, logo, folders, items, pages } = state;
  return { app: APP, format: SHAPE, savedAt: new Date().toISOString(), settings, logo, folders: [...folders.values()], items: [...items.values()], pages: [...pages.values()] };
}

/** Turns a backup file into storage entries, or throws a sentence saying what is wrong. Nothing is cut short to make it fit. */
export function readBackup(raw) {
  if (raw?.app !== APP) throw new Error("That file isn't a Command Center backup.");
  if (raw.format !== SHAPE) throw new Error(raw.format > SHAPE ? "That backup comes from a newer version of the extension. Nothing was changed." : "That backup is too old for this version. Nothing was changed.");
  const out = { settings: clean.settings(raw.settings) };
  if (raw.logo) out.logo = clean.logo(raw.logo);
  for (const type of ["folder", "item", "page"]) {
    const list = raw[PLACES[type]];
    if (!Array.isArray(list) || list.length > MAX_THINGS) throw new Error("The backup is damaged, so nothing was changed.");
    for (const x of list) {
      const good = clean[type](x);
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
  const diagram = { id: "example-diagram", kind: "note", folder: "", title: "Example diagram", order: order + 1, updatedAt: now, view: false,
    body: 'flowchart LR\n  A[Paste a diagram from an AI chat] --> B{Mermaid, text or SVG?}\n  B -->|Any of them| C["Drawn here, safely"]\n  C --> D[(Saved in your library)]' };
  const prompt = { id: "example-prompt", kind: "prompt", folder: "", title: "Ask an AI for a diagram", order: order + 2, updatedAt: now, view: false,
    body: "Draw this as a Mermaid flowchart inside one ```mermaid code block. Put every label that contains brackets, quotes or slashes in double quotes." };
  const page = { id: "main", title: "Desk", order: 1, windows: [
    { id: "w-board", type: "board", item: "", x: 20, y: 20, w: 820, h: 440, z: 1 },
    { id: "w-example", type: "item", item: diagram.id, x: 20, y: 480, w: 820, h: 260, z: 2 }
  ] };
  return { [`item:${diagram.id}`]: diagram, [`item:${prompt.id}`]: prompt, [`page:${page.id}`]: page };
}
