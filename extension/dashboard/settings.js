/** dashboard/settings.js: alerts, quiet hours, reminders, GitHub, widgets, sounds, theme, colors, logo, shortcuts (from help.js) and backup. Changes are saved as you make them. */
import { $, el, icon, toast, dialog, confirm, field } from "./ui.js";
import { GITHUB, ICONS, has, ask, giveUp } from "./access.js";
import { shortcutRows } from "./help.js";
import { redraw as redrawWidgets, startWidgets } from "./widgets.js";
import { stamp } from "./files.js";
import { state, clean, save, flush, makeBackup, readBackup, replaceAll } from "../lib/store.js";
import { BUILT_IN, listSounds, saveSound, deleteSound, play } from "../lib/sounds.js";
import { PICKS, shades, contrast } from "../lib/colors.js";
import { redrawAll, setViewerColors } from "./viewer-frame.js";
import { refreshBoards } from "./board.js";
import { isHalf, sideOpen, toggleHalfSide } from "./beside.js";

const store = () => { save("settings", state.settings); applySettings(); };

function quietNow(s) {
  if (!s.quiet) return false;
  const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), d = new Date(), at = d.getHours() * 60 + d.getMinutes(), a = min(s.quietStart), b = min(s.quietEnd);
  return a === b ? false : a < b ? at >= a && at < b : at >= a || at < b;
}

/* ---------- the colors you picked, on top of theme.css ---------- */
const root = document.documentElement;
let usual = null, painted = "", drawn = "";
/** The colors in theme.css, for both themes, read before anything is laid over them. */
function usualColors() {
  if (usual) return usual;
  const was = root.dataset.theme, out = {};
  for (const theme of ["dark", "light"]) {
    root.dataset.theme = theme;
    const cs = getComputedStyle(root), v = (k) => cs.getPropertyValue(k).trim();
    out[theme] = { ...Object.fromEntries(PICKS.map(([k, , name]) => [k, v(name)])), series: [1, 2, 3, 4, 5, 6].map((n) => v(`--diagram-${n}`)) };
  }
  root.dataset.theme = was;
  return (usual = out);
}
const picksOf = (theme) => Object.fromEntries(PICKS.map(([k]) => [k, state.settings.colors[`${theme}-${k}`]]));
function paint({ boxes = true } = {}) {
  const theme = state.settings.theme, base = usualColors()[theme], out = shades(picksOf(theme), base, theme === "dark"), now = theme + JSON.stringify(out);
  if (now !== painted) {
    painted = now; root.dataset.theme = theme; root.removeAttribute("style");
    for (const [k, v] of Object.entries(out)) root.style.setProperty(k, v);
  }
  if (boxes && now !== drawn) { drawn = now; setViewerColors(Object.fromEntries(Object.entries(out).filter(([, v]) => v[0] === "#"))); redrawAll(); }
}

export function applySettings() {
  const s = state.settings, side = sideOpen(s.sidebar);
  paint();
  $("side").hidden = !side; $("toggleSide").setAttribute("aria-expanded", String(side));
  const logo = state.logo[s.theme] || state.logo.dark || state.logo.light, spot = $("logo");
  if (spot.dataset.src !== logo) { spot.dataset.src = logo; spot.replaceChildren(logo ? el("img", { src: logo, alt: "Your logo" }) : "Add your logo"); spot.dataset.tip = logo ? "Change your logo in Settings" : "Add your logo in Settings"; spot.classList.toggle("none", !logo); }
  const themeBtn = $("toggleTheme");
  if (themeBtn) { themeBtn.textContent = s.theme === "dark" ? "Dark" : "Light"; themeBtn.setAttribute("aria-pressed", String(s.theme === "dark")); }
  const off = s.dnd && (!s.dndUntil || Date.now() < s.dndUntil);
  const words = off ? (s.dndUntil ? `Alerts off until ${new Date(s.dndUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "Alerts off") : quietNow(s) ? "Quiet hours" : "Alerts on";
  if (!$("alerts").querySelector("span")) $("alerts").append(el("span"));
  const pic = off || quietNow(s) ? "bellOff" : "bell"; if ($("alerts").querySelector(".icon")?.dataset.name !== pic) { $("alerts").querySelector(".icon")?.remove(); $("alerts").prepend(icon(pic)); } // shown instead of the words when there is little room
  $("alerts").querySelector("span").textContent = words; $("alerts").setAttribute("aria-label", words); $("alerts").dataset.tip = `${words}. Click to turn alerts ${off ? "on" : "off"}`;
  $("alerts").setAttribute("aria-pressed", String(off));
}
export function toggleAlerts() { const s = state.settings, off = s.dnd && (!s.dndUntil || Date.now() < s.dndUntil); s.dnd = !off; s.dndUntil = 0; store(); toast(s.dnd ? "Alerts are off until you turn them on again." : "Alerts are on."); }
export function toggleSide() { if (isHalf()) return toggleHalfSide(); state.settings.sidebar = !state.settings.sidebar; store(); }
export function toggleTheme() { state.settings.theme = state.settings.theme === "dark" ? "light" : "dark"; store(); }

const check = (label, get, set) => { const c = el("input", { type: "checkbox", checked: get(), onchange: () => { set(c.checked); store(); } }); return el("label", { class: "check" }, c, label); };
const number = (label, min, max, get, set) => { const c = el("input", { type: "number", min, max, value: get(), onchange: () => { const v = Math.min(max, Math.max(min, Math.round(Number(c.value)) || min)); c.value = v; set(v); store(); } }); return field(label, c); };
const time = (label, key) => { const c = el("input", { type: "time", value: state.settings[key], onchange: () => { if (c.value) { state.settings[key] = c.value; store(); } } }); return field(label, c); };

async function soundRows(box) {
  const s = state.settings, mine = await listSounds().catch(() => []);
  const options = [...BUILT_IN, ...mine.map((m) => [`custom:${m.id}`, m.name])];
  box.replaceChildren(
    ...[["claudeDone", "Claude finished"], ["codexDone", "Codex or ChatGPT finished"], ["geminiDone", "Gemini finished"], ["githubDone", "GitHub Actions passed"], ["githubFailed", "GitHub Actions failed"], ["needsAttention", "Needs your OK"], ["reminder", "Reminder"]].map(([key, label]) => {
      const pick = el("select", { "aria-label": label, onchange: () => { s.sounds[key] = pick.value; store(); } }, options.map(([v, t]) => el("option", { value: v, textContent: t, selected: v === s.sounds[key] })));
      return el("div", { class: "sound" }, el("span", { textContent: label }), pick, el("button", { type: "button", textContent: "Play", onclick: () => play(pick.value, s.volume) }));
    }),
    ...mine.map((m) => el("div", { class: "sound" }, el("span", { class: "soft", textContent: `Your sound: ${m.name}` }), el("button", { type: "button", textContent: "Delete", onclick: async () => { if (await confirm(`Delete the sound “${m.name}”?`, "Alerts that use it go back to a built-in chime.", "Delete")) { await deleteSound(m.id); for (const k of Object.keys(s.sounds)) if (s.sounds[k] === `custom:${m.id}`) s.sounds[k] = "soft_chime"; store(); soundRows(box); } } }))),
    el("label", { class: "button" }, "Add your own sound", el("input", { type: "file", accept: "audio/*", hidden: true, onchange: (e) => {
      const f = e.target.files[0]; e.target.value = "";
      if (!f) return;
      if (f.size > 3_000_000) return toast("That sound is larger than 3 MB.");
      if (f.type && !f.type.startsWith("audio/")) return toast("That file isn't an audio file.");
      const r = new FileReader();
      r.onerror = () => toast("Couldn't read that audio file.");
      r.onload = async () => {
        if (typeof r.result !== "string" || !/^data:audio\//i.test(r.result)) return toast("That file isn't a supported audio file.");
        await saveSound({ id: crypto.randomUUID(), name: f.name, dataUrl: r.result }); soundRows(box);
      };
      r.readAsDataURL(f);
    } }))
  );
}

/* ---------- the Look section ---------- */
function colorRows(box) {
  const s = state.settings, names = { dark: "Dark", light: "Light" }, warn = el("p", { class: "warn", role: "status" });
  const check = () => {
    const bad = Object.keys(names).flatMap((t) => { const c = { ...usualColors()[t] }; for (const [k, v] of Object.entries(picksOf(t))) if (v) c[k] = v; return [["panels", c.panel], ["background", c.bg]].filter(([, g]) => contrast(c.ink, g) < 4.5).map(([n, g]) => `${names[t]}: text on ${n} is hard to read (${contrast(c.ink, g).toFixed(1)} to 1; aim for 4.5 or more).`); });
    warn.textContent = bad.join(" ");
  };
  const pick = (t, k, label) => { const key = `${t}-${k}`, c = el("input", { type: "color", value: s.colors[key] || usualColors()[t][k], "aria-label": `${label}, ${names[t]} theme`,
    oninput: () => { s.colors[key] = c.value; paint({ boxes: false }); check(); }, onchange: () => { s.colors[key] = c.value; store(); check(); } }); return c; };
  box.replaceChildren(
    el("div", { class: "color-grid" }, el("span"), el("span", { class: "soft", textContent: "Dark" }), el("span", { class: "soft", textContent: "Light" }), PICKS.flatMap(([k, label]) => [el("span", { textContent: label }), pick("dark", k, label), pick("light", k, label)])),
    warn, el("button", { type: "button", textContent: "Reset all colors", onclick: () => { for (const k of Object.keys(s.colors)) s.colors[k] = ""; store(); colorRows(box); } }));
  check();
}
function logoRows(box) {
  const set = (t, v) => { state.logo = { ...state.logo, [t]: v }; save("logo", state.logo); applySettings(); logoRows(box); };
  box.replaceChildren(...[["dark", "For the dark theme"], ["light", "For the light theme"]].map(([t, label]) => el("div", { class: "logo-row" },
    el("span", { textContent: label }),
    el("span", { class: `logo-seen ${t}` }, state.logo[t] ? el("img", { src: state.logo[t], alt: label }) : el("span", { textContent: "None" })),
    el("label", { class: "button" }, state.logo[t] ? "Change" : "Add", el("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,image/svg+xml", hidden: true, "aria-label": `Logo ${label.toLowerCase()}`, onchange: (e) => {
      const f = e.target.files[0]; e.target.value = ""; if (!f) return;
      if (f.size > 1_000_000) return toast("That picture is larger than 1 MB.");
      const r = new FileReader();
      r.onerror = () => toast("Couldn't read that picture.");
      r.onload = async () => {
        const good = clean.logo({ dark: r.result }).dark; if (!good) return toast("Use a PNG, JPG, WebP, GIF or SVG picture.");
        const img = el("img", { src: good }); try { await img.decode(); } catch { return toast("That file can't be shown as a picture."); }
        set(t, good);
      };
      r.readAsDataURL(f);
    } })),
    state.logo[t] ? el("button", { type: "button", textContent: "Remove", onclick: () => set(t, "") }) : null)));
}

/* ---------- backup ---------- */
function download() {
  flush();
  const url = URL.createObjectURL(new Blob([JSON.stringify(makeBackup(), null, 1)], { type: "application/json" }));
  el("a", { href: url, download: `command-center-backup-${stamp()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  toast("Backup downloaded. Your own sounds are not in it.");
}
async function restore(file) {
  let entries;
  try { entries = readBackup(JSON.parse(await file.text())); } catch (e) { return toast(e instanceof SyntaxError ? "That file isn't a Command Center backup. Nothing was changed." : e.message); }
  const count = (t) => Object.keys(entries).filter((k) => k.startsWith(`${t}:`)).length;
  if (!count("page")) return toast("That backup has no pages. Nothing was changed.");
  if (!await confirm("Replace everything with this backup?", `The backup holds ${count("item")} notes and prompts, ${count("widget")} widgets and ${count("page")} pages. What you have now is replaced. Download a backup first if you want to keep it.`, "Replace")) return;
  if (!entries.logo && (state.logo.dark || state.logo.light)) entries.logo = state.logo; // backups from early builds have no logo: keep yours
  try { await replaceAll(entries); } catch { return toast("Not restored: Chrome's storage for this extension is full. What you had is still there."); }
  location.reload();
}

export async function openSettings() {
  const s = state.settings, sounds = el("div"), colors = el("div", { class: "colors-box" }), logos = el("div", { class: "logos" });
  const volReadout = el("span", { class: "count", textContent: `${Math.round(s.volume * 100)}%` });
  const volume = el("input", {
    type: "range", min: 0, max: 100, value: Math.round(s.volume * 100),
    oninput: () => { s.volume = volume.value / 100; volReadout.textContent = `${volume.value}%`; },
    onchange: () => { s.volume = volume.value / 100; store(); }
  });
  const snooze = (label, minutes) => el("button", { type: "button", textContent: label, onclick: () => { s.dnd = true; s.dndUntil = Date.now() + minutes * 60000; store(); toast(`Alerts are off for ${label}.`); } });
  const theme = el("select", { onchange: () => { s.theme = theme.value; store(); } }, [["dark", "Dark"], ["light", "Light"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: v === s.theme })));
  const where = el("select", { onchange: () => { s.openIn = where.value; store(); refreshBoards(); } }, [["beside", "Beside the board"], ["tab", "In its own full tab"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: v === s.openIn })));
  soundRows(sounds); colorRows(colors); logoRows(logos);
  const sites = el("select", { onchange: () => { s.openWidgets = sites.value; store(); redrawWidgets(); } }, [["beside", "Beside the page"], ["tab", "In its own full tab"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: v === s.openWidgets })));
  // Chrome asks about these two itself, and only right after a click. What it answered is what counts, not what is saved here.
  const seesGitHub = await has(GITHUB) && s.github !== "off", seesIcons = await has(ICONS), find = () => chrome.runtime.sendMessage({ type: "FIND_GITHUB" }).catch(() => {});
  const which = el("select", { onchange: () => { s.github = which.value; store(); setTimeout(find, 100); } }, [["all", "Every GitHub tab"], ["runs", "Only Action runs"]].map(([v, t]) => el("option", { value: v, textContent: t, selected: v === s.github }))), whichRow = field("Which tabs", which);
  whichRow.hidden = !seesGitHub;
  const github = el("input", { type: "checkbox", checked: seesGitHub, onchange: async () => {
    const on = github.checked && await ask(GITHUB); if (github.checked && !on) toast("Chrome didn't get your permission, so GitHub stays off the board.");
    github.checked = on; whichRow.hidden = !on; s.github = on ? which.value : "off"; store();
    if (!on) await giveUp(GITHUB);
    setTimeout(find, 100);
  } });
  const icons = el("input", { type: "checkbox", checked: seesIcons, onchange: async () => {
    if (icons.checked) { icons.checked = await ask(ICONS); if (icons.checked) startWidgets(); return; }
    await giveUp(ICONS); for (const w of state.widgets.values()) if (w.icon) { w.icon = ""; save("widget", w); } redrawWidgets();
  } });
  await dialog("Settings", [
    el("section", {}, el("h3", { textContent: "Alerts" }),
      check("Show desktop notifications", () => s.desktop, (v) => { s.desktop = v; }),
      check("Hide names in desktop notifications (for screen sharing)", () => s.privateNotifications, (v) => { s.privateNotifications = v; }),
      el("div", { class: "row" }, el("span", { textContent: "Turn alerts off for" }), snooze("1 hour", 60), snooze("2 hours", 120), snooze("8 hours", 480)),
      check("Quiet hours every day", () => s.quiet, (v) => { s.quiet = v; }), el("div", { class: "row" }, time("From", "quietStart"), time("Until", "quietEnd"))),
    el("section", {}, el("h3", { textContent: "Reminders" }),
      check("Remind me while a chat is waiting", () => s.reminders.on, (v) => { s.reminders.on = v; }),
      el("div", { class: "row" }, number("Every (minutes)", 1, 240, () => s.reminders.every, (v) => { s.reminders.every = v; }), number("At most (0 = no limit)", 0, 50, () => s.reminders.max, (v) => { s.reminders.max = v; })),
      check("When it needs my OK", () => s.reminders.attention, (v) => { s.reminders.attention = v; }), check("When it has finished", () => s.reminders.done, (v) => { s.reminders.done = v; })),
    el("section", {}, el("h3", { textContent: "GitHub" }), el("label", { class: "check" }, github, "Show GitHub tabs on the board"), whichRow,
      el("p", { class: "soft", textContent: "The page of an Action run is Working while it runs, then Finished if it passed or Needs you if it failed. Other GitHub pages are Idle. Chrome will say the extension can read and change your data on github.com. It looks only at each tab's address, title and icon, and runs nothing in GitHub's pages. Switching this off gives the permission back." })),
    el("section", {}, el("h3", { textContent: "Widgets" }), field("A widget opens its website", sites), el("label", { class: "check" }, icons, "Show the websites' own icons"),
      el("p", { class: "soft", textContent: "The icons come from what Chrome already keeps on this computer. Its question is worded “Read the icons of the websites you visit”." })),
    el("section", {}, el("h3", { textContent: "Opening a chat" }), field("Go to chat opens it", where), check("Remind me how to close a chat beside the board without losing its card", () => s.closeTip, (v) => { s.closeTip = v; })),
    el("section", {}, el("h3", { textContent: "Sounds" }), field("Volume", el("div", { class: "row" }, volume, volReadout)), sounds),
    el("section", {}, el("h3", { textContent: "Look" }), field("Theme", theme),
      el("h4", { textContent: "Colors" }), el("p", { class: "soft", textContent: "Claude Code uses Claude's color, and Codex uses ChatGPT's. GitHub's is for its cards on the board. Shades, lines and button text are worked out for you." }), colors,
      el("h4", { textContent: "Logo" }), el("p", { class: "soft", textContent: "It sits at the bottom left. If you add only one, both themes use it." }), logos),
    el("section", {}, el("h3", { textContent: "Shortcuts" }), el("p", { class: "soft", textContent: "Click one to read more." }), shortcutRows()),
    el("section", {}, el("h3", { textContent: "Backup" }), el("p", { class: "soft", textContent: "Everything is kept only in this Chrome profile. Removing the extension deletes it. The backup file isn't encrypted and holds all your notes, so keep it somewhere private." }),
      el("div", { class: "row" }, el("button", { type: "button", textContent: "Download backup", onclick: download }), el("label", { class: "button" }, "Restore a backup", el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) restore(f); } }))))
  ], [["Close", null]], { wide: true, closer: "Close Settings", nav: true });
}
