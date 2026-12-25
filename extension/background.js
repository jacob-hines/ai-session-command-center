/**
 * background.js: keeps track of your AI tabs, gives the alerts and opens the dashboard.
 *
 * Rules it follows
 *   - A script inside an AI page may only say "working", "attention" or "idle". It can't read anything or give orders.
 *   - No access beyond the AI sites in manifest.json, and GitHub if you allow it in Settings. No code run in pages on demand, no network.
 *   - On GitHub nothing runs in the page at all: this worker looks at the tab's address, title and icon.
 *   - Chrome stops this worker after about 30 idle seconds, so nothing important lives in a variable.
 */
import "./config/sites.js";
import { clean, firstPage, savedBy, upgrade, SHAPE } from "./lib/store.js";
const { AISites } = globalThis, { GITHUB } = AISites;

const DASHBOARD = chrome.runtime.getURL("dashboard.html");
// Scripts inside the AI pages must not be able to read what you saved.
for (const area of [chrome.storage.local, chrome.storage.session]) area.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }).catch(() => {});

/** False when what is saved was made by another version. Then nothing here may write to it. */
const mayWrite = async () => (await chrome.storage.local.get("schema")).schema === SHAPE;
const settings = async () => clean.settings((await chrome.storage.local.get("settings")).settings);

/* ---------- one change at a time, always starting from what is stored ---------- */
let queue = Promise.resolve();
function inTurn(work) { const run = queue.then(work, work); queue = run.catch(() => {}); return run; }

/** chats: { [tabId]: { tabId, windowId, site, label, key, title, status, since, detail, seen, remindedAt, reminders } }. A GitHub tab is one too, with `shown`: the icon it had */
const withChats = (change) => inTurn(async () => {
  const { chats = {} } = await chrome.storage.session.get("chats");
  const before = JSON.stringify(chats);
  const result = await change(chats);
  if (JSON.stringify(chats) !== before) {
    await chrome.storage.session.set({ chats });
    const waiting = Object.values(chats).filter((c) => ["attention", "done"].includes(c.status) && !c.seen);
    chrome.action.setBadgeText({ text: waiting.length ? String(waiting.length) : "" });
    chrome.action.setBadgeBackgroundColor({ color: waiting.some((c) => c.status === "attention") ? "#b4530a" : "#1d7a46" });
  }
  return result;
});

/* ---------- your temporary name for a chat ---------- */
/**
 * temps: { [chat address]: { name, muted } }. Kept in Chrome's memory, never on disk, so there is nothing to tidy up:
 * quitting Chrome or updating the extension clears it. Changed only inside withChats, so one change can't undo another.
 */
const temps = async () => (await chrome.storage.session.get("temps")).temps || {};
const blank = { name: "", muted: false };
async function setTemp(key, patch) {
  const all = await temps(), now = { ...blank, ...all[key], ...patch };
  if (now.name || now.muted) all[key] = now; else delete all[key];
  await chrome.storage.session.set({ temps: all });
}
/** A new chat has no address of its own yet, so its name is kept under its tab and moved once the chat gets one. */
async function moveTemp(from, to) {
  const all = await temps(), a = all[from], b = all[to];
  if (!a) return;
  delete all[from]; all[to] = b ? { name: b.name || a.name, muted: b.muted || a.muted } : a;
  await chrome.storage.session.set({ temps: all });
}

/* ---------- alerts ---------- */
function quietNow(s, now = new Date()) {
  if (s.dnd && (!s.dndUntil || Date.now() < s.dndUntil)) return true;
  if (!s.quiet) return false;
  const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), at = now.getHours() * 60 + now.getMinutes(), a = min(s.quietStart), b = min(s.quietEnd);
  return a === b ? false : a < b ? at >= a && at < b : at >= a || at < b;
}

let creatingOffscreen = null;
async function ensureOffscreen() {
  if ((await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] })).length) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({ url: "offscreen.html", reasons: ["AUDIO_PLAYBACK"], justification: "Play the chime you chose." }).catch(() => {}).finally(() => { creatingOffscreen = null; });
  }
  await creatingOffscreen;
}

async function playSound(sound, volume) {
  await ensureOffscreen();
  for (let i = 0; i < 6; i++) {
    const ok = await chrome.runtime.sendMessage({ type: "PLAY", sound, volume }).then((r) => Boolean(r?.ok), () => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 60));
  }
}

async function alertFor(chat, kind) {
  const s = await settings();
  if (quietNow(s)) return;
  const temp = { ...blank, ...(await temps())[chat.key] };
  if (temp.muted) return;
  const site = AISites.SITES.find((x) => x.id === chat.site), github = chat.site === GITHUB.id;
  const sound = kind === "reminder" ? s.sounds.reminder : github ? s.sounds[kind === "done" ? "githubDone" : "githubFailed"] : kind === "attention" ? s.sounds.needsAttention : s.sounds[site?.sound];
  if (sound && sound !== "none") await playSound(sound, s.volume);
  if (!s.desktop) return;
  const what = { attention: github ? "failed" : "needs your OK", reminder: "is still waiting for you", done: github ? "passed" : "has finished" }[kind];
  const message = s.privateNotifications ? "Open Command Center to view." : chat.title + (temp.name ? `\n${temp.name.slice(0, 90)}` : "");
  chrome.notifications.create(`chat_${chat.tabId}_${Date.now()}`, {
    type: "basic", iconUrl: "icons/icon128.png", title: `${chat.label} ${what}`,
    message, priority: kind === "attention" ? 2 : 1
  });
}

/* ---------- what a script inside an AI page may say ---------- */
const fromPage = {
  async STATUS(msg, sender) {
    const path = typeof msg.path === "string" && msg.path.startsWith("/") ? msg.path.slice(0, 500) : "/";
    const site = AISites.find(sender.origin, path), tab = sender.tab;
    if (!site || !["working", "attention", "idle"].includes(msg.status)) return;
    const fresh = AISites.isNewChat(site, path), key = fresh ? `new:${tab.id}` : sender.origin + path;
    const due = await withChats(async (chats) => {
      const old = chats[tab.id];
      // Sending the first message in a new chat gives it an address while the AI starts working. Opening another chat
      // from the list also changes the address, but nothing is working then, so the temporary name stays with the new chat.
      const begun = old?.key.startsWith("new:") && key !== old.key ? { key: old.key, at: Date.now() } : old?.key === key ? old.begun : null;
      const started = begun && Date.now() - begun.at < 15000 && (msg.status === "working" || old.status === "working");
      if (started) await moveTemp(begun.key, key);
      const sameChat = old && (old.key === key || started);
      const c = chats[tab.id] = {
        status: "parked", since: Date.now(), detail: "", seen: false, remindedAt: 0, reminders: 0,
        ...(sameChat ? old : {}),
        tabId: tab.id, windowId: tab.windowId, site: site.id, label: site.label, key, title: String(msg.title || site.label).slice(0, 200),
        begun: started ? null : begun
      };
      const next = msg.status === "idle" ? (["working", "attention", "done"].includes(c.status) ? "done" : "parked") : msg.status;
      c.detail = next === "attention" ? String(msg.detail || "").slice(0, 40) : "";
      if (next === c.status) return null;
      const was = c.status;
      Object.assign(c, { status: next, since: Date.now(), seen: false, remindedAt: 0, reminders: 0 });
      return next === "attention" ? ["attention", { ...c }] : next === "done" && was === "working" ? ["done", { ...c }] : null;
    });
    if (!due) return;
    if (await lookingAt(tab.id)) await seen(tab.id); // one chime, but no number on the icon and no reminders
    await alertFor(due[1], due[0]);
  },
  async SETTLING(_msg, sender) { setTimeout(() => ping(sender.tab.id), 3000); },
  /** The page is closing or reloading. A reload answers the ping a moment later and keeps its card. */
  async GONE(_msg, sender) { const id = sender.tab.id; setTimeout(async () => { if (!(await stillThere(id, true))) forget(id); }, 4000); }
};

const forget = (tabId) => withChats(async (chats) => { if (chats[tabId]) await setTemp(`new:${tabId}`, blank); delete chats[tabId]; });
const ping = (tabId, again = false) => chrome.tabs.sendMessage(tabId, { type: "PING", again }, { frameId: 0 }).then(() => true, () => false);
/** Is this tab still what its card says? A chat's own script answers. GitHub has none, so there the tab's address is looked at. */
async function stillThere(tabId, again) {
  if ((await chrome.storage.session.get("chats")).chats?.[tabId]?.site !== GITHUB.id) return ping(tabId, again);
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!onGitHub(tab)) return ping(tabId, again);
  await lookAtGitHub(tab);
  return true;
}
const seen = (tabId) => withChats((chats) => { const c = chats[tabId]; if (c && !c.seen && ["attention", "done"].includes(c.status)) { c.seen = true; c.reminders = 0; } });

/* ---------- GitHub ---------- */
/** The address is only there if you allowed GitHub. Without that Chrome keeps it from the extension. */
const onGitHub = (tab) => Boolean(tab?.url?.startsWith(`${GITHUB.origin}/`));
async function lookAtGitHub(tab) {
  const { github } = await settings(), path = new URL(tab.url).pathname, run = new RegExp(GITHUB.run).exec(path)?.[0];
  if (github === "off" || (github === "runs" && !run)) return forgetGitHub(tab.id);
  // A run keeps its card while you look at its jobs. Other pages share one card for as long as the tab stays in the same repository.
  const key = GITHUB.origin + (run || path.split("/").slice(0, 3).join("/")), icon = tab.favIconUrl || "", name = /[^/?#]*(?=[?#]|$)/.exec(icon)?.[0].slice(0, 60) || "";
  const status = run ? GITHUB.icons.find(([, re]) => new RegExp(re, "i").test(name))?.[0] || "" : "";
  const due = await withChats((chats) => {
    const old = chats[tab.id]?.key === key ? chats[tab.id] : null;
    const c = chats[tab.id] = {
      status: "parked", since: Date.now(), detail: "", seen: true, remindedAt: 0, reminders: 0, shown: null, ...(old || {}),
      tabId: tab.id, windowId: tab.windowId, site: GITHUB.id, label: run ? GITHUB.runLabel : GITHUB.label, key, title: (tab.title || GITHUB.label).replace(/ · GitHub$/, "").slice(0, 200)
    };
    if (old && (!icon || (tab.status === "loading" && !status))) return null; // it is loading again: the icon follows in a moment
    c.detail = GITHUB.words[status] || (run && icon ? `unknown:${name}` : "");
    if (c.shown === status) return null; // nothing new, so a card you dragged elsewhere stays there
    const was = c.shown; c.shown = status;
    Object.assign(c, { status: status || "parked", since: Date.now(), remindedAt: 0, reminders: 0 });
    // Only a run that was going on while its page was open is news. One that had ended before you opened it isn't.
    const news = was === "working" && ["done", "attention"].includes(status); c.seen = !news;
    return news ? [status, { ...c }] : null;
  });
  if (!due) return;
  if (await lookingAt(tab.id)) await seen(tab.id);
  await alertFor(due[1], due[0]);
}
const forgetGitHub = async (tabId) => { if ((await chrome.storage.session.get("chats")).chats?.[tabId]?.site === GITHUB.id) await forget(tabId); };
/** Finds the GitHub tabs that are open, and takes cards off that should no longer be there. */
async function findGitHub() {
  const allowed = await chrome.permissions.contains({ origins: [`${GITHUB.origin}/*`] }), on = allowed && (await settings()).github !== "off";
  const tabs = on ? await chrome.tabs.query({ url: `${GITHUB.origin}/*` }) : [];
  for (const tab of tabs) await lookAtGitHub(tab);
  const { chats = {} } = await chrome.storage.session.get("chats");
  for (const c of Object.values(chats)) if (c.site === GITHUB.id && !tabs.some((t) => t.id === c.tabId)) await forgetGitHub(c.tabId);
}
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.url || change.title || change.favIconUrl || change.status) (onGitHub(tab) ? lookAtGitHub(tab) : forgetGitHub(id)).catch(() => {}); });
chrome.permissions.onAdded.addListener(() => findGitHub()); chrome.permissions.onRemoved.addListener(() => findGitHub());

/** Chrome gives two tabs shown side by side the same split number. -1 means: not side by side. */
const split = (tab) => tab?.splitViewId ?? -1;
/** The tabs on screen in a window: the active one, and the one beside it if there is one. */
async function onScreen(windowId) {
  const tabs = await chrome.tabs.query({ windowId }).catch(() => []), front = tabs.find((t) => t.active);
  return tabs.filter((t) => t === front || (split(front) !== -1 && split(t) === split(front)));
}
/** True when that chat is in front of you. Then a reminder would only be noise. */
async function lookingAt(tabId) {
  const tab = await chrome.tabs.get(tabId).catch(() => null), win = tab && await chrome.windows.get(tab.windowId).catch(() => null);
  return Boolean(win?.focused) && (await onScreen(tab.windowId)).some((t) => t.id === tabId);
}

/** Changes one of the small things kept in Chrome's memory. places: how a tab was pinned or grouped before it was put beside the page. widgetTabs: the tab each widget opened */
const inSession = (name, change) => inTurn(async () => { const all = (await chrome.storage.session.get(name))[name] || {}; change(all); await chrome.storage.session.set({ [name]: all }); });

/* ---------- a chat beside the dashboard ---------- */
/** Chrome shows two tabs side by side only if they are neighbours in the same window, both pinned or not, and in the same group. */
async function match(tabId, to) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.pinned !== to.pinned) await chrome.tabs.update(tabId, { pinned: to.pinned });
  if ((tab.groupId ?? -1) !== (to.groupId ?? -1)) await (to.groupId > -1 ? chrome.tabs.group({ tabIds: [tabId], groupId: to.groupId }) : chrome.tabs.ungroup([tabId]));
}
/** Ends side by side. The chat stays open as an ordinary tab, pinned or grouped as it was. */
async function putBack(homeId) {
  const home = await chrome.tabs.get(homeId), id = split(home);
  if (id === -1) return { ok: true };
  const chat = (await chrome.tabs.query({ windowId: home.windowId })).find((t) => split(t) === id && t.id !== homeId);
  await chrome.tabs.unsplit(id);
  await chrome.tabs.update(homeId, { active: true });
  const { places = {} } = await chrome.storage.session.get("places"), was = chat && places[chat.id];
  if (was) await match(chat.id, was).catch(() => {}); // the group may be gone
  return { ok: true };
}
async function openBeside(homeId, chatId) {
  let home = await chrome.tabs.get(homeId), chat = await chrome.tabs.get(chatId);
  if (split(home) === -1 || split(home) !== split(chat)) {
    if (split(home) !== -1) await putBack(homeId);
    if (split(chat) !== -1) await chrome.tabs.unsplit(split(chat));
    if (chat.windowId !== home.windowId) await chrome.tabs.move(chatId, { windowId: home.windowId, index: -1 });
    home = await chrome.tabs.get(homeId);
    await inSession("places", (places) => { places[chatId] = { pinned: chat.pinned, groupId: chat.groupId ?? -1 }; });
    await withChats((chats) => { if (chats[chatId]) chats[chatId].windowId = home.windowId; });
    await match(chatId, home);
    home = await chrome.tabs.get(homeId); chat = await chrome.tabs.get(chatId);
    if (chat.index !== home.index + 1) await chrome.tabs.move(chatId, { index: chat.index < home.index ? home.index : home.index + 1 });
    await chrome.tabs.createSplit([homeId, chatId]);
  }
  await chrome.tabs.update(chatId, { active: true });
  await seen(chatId);
  return { ok: true, beside: true };
}

async function goTo(tabId) {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (!tab) { await forget(tabId); return { ok: false }; }
  await chrome.windows.update(tab.windowId, { focused: true });
  await chrome.tabs.update(tabId, { active: true });
  await seen(tabId);
  return { ok: true };
}

/**
 * Opens a widget's website in a tab of its own, or goes back to the tab it opened before. The site is never part of the page, and
 * Chrome doesn't tell the extension what is in that tab or where you go in it.
 */
async function openWidget(id, beside, home) {
  const widget = clean.widget((await chrome.storage.local.get(`widget:${id}`))[`widget:${id}`]);
  if (!widget) return { ok: false };
  const before = (await chrome.storage.session.get("widgetTabs")).widgetTabs?.[id];
  let tab = before === undefined ? null : await chrome.tabs.get(before).catch(() => null);
  if (!tab) {
    tab = await chrome.tabs.create({ url: widget.url, active: false, windowId: home.windowId, index: home.index + 1 });
    await inSession("widgetTabs", (all) => { all[id] = tab.id; });
  }
  if (beside && chrome.tabs.createSplit) try { return await openBeside(home.id, tab.id); } catch { /* Chrome refused: the tab itself then */ }
  return goTo(tab.id);
}

/* ---------- what the dashboard may ask ---------- */
const fromDashboard = {
  /** Beside the dashboard, if that is what the setting says and Chrome can (version 155 and later). Otherwise it switches to the chat's tab. */
  async GO_TO({ tabId, beside }, sender) {
    if (beside !== false && chrome.tabs.createSplit && sender.tab) try { return await openBeside(sender.tab.id, Number(tabId)); } catch { /* the chat may be gone, or Chrome refused: do it the old way */ }
    return goTo(Number(tabId));
  },
  PUT_BACK: (_msg, sender) => putBack(sender.tab.id),
  /** The chat beside the dashboard gets a tab to itself again, and you go there. The dashboard has its full width back. */
  async FULL_TAB({ tabId }, sender) { await putBack(sender.tab.id); return goTo(Number(tabId)); },
  /** Chrome's own × closed a chat beside the board. The same address opens again behind the board, and its tile comes back with its temporary name. */
  async REOPEN({ key }, sender) {
    let url; try { url = new URL(String(key)); } catch { return { ok: false }; }
    if (!AISites.find(url.origin, url.pathname) && url.origin !== GITHUB.origin) return { ok: false };
    await chrome.tabs.create({ url: url.origin + url.pathname, active: false, windowId: sender.tab.windowId });
    return { ok: true };
  },
  OPEN_WIDGET: ({ id, beside }, sender) => openWidget(String(id), beside !== false, sender.tab),
  /** Its address changed, or it is gone. The tab it opened stays, as an ordinary tab. */
  async FORGET_WIDGET({ id }) { await inSession("widgetTabs", (all) => { delete all[String(id)]; }); return { ok: true }; },
  async FIND_GITHUB() { await findGitHub(); return { ok: true }; },
  async SET_STATUS({ tabId, status }) {
    if (!["attention", "done", "working", "parked"].includes(status)) return { ok: false };
    await withChats((chats) => { const c = chats[tabId]; if (c && c.status !== status) Object.assign(c, { status, detail: "", since: Date.now(), seen: true, remindedAt: 0, reminders: 0 }); });
    return { ok: true };
  },
  /** key: the chat you typed for. A tab can turn to another chat in the meantime, and the words must not end up there. A new chat may just have got its address. */
  async SET_TEMP({ tabId, key, patch }) {
    await withChats(async (chats) => { if (chats[tabId] && typeof key === "string") await setTemp(key.startsWith("new:") ? chats[tabId].key : key, { ...(typeof patch?.name === "string" && { name: patch.name }), ...(typeof patch?.muted === "boolean" && { muted: patch.muted }) }); });
    return { ok: true };
  },
  async CHECK_TABS() { await checkTabs(true); return { ok: true }; }
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || typeof msg?.type !== "string") return;
  const own = sender.url?.startsWith(DASHBOARD);
  const page = !own && sender.tab && sender.frameId === 0 && AISites.origins.includes(sender.origin);
  const table = own ? fromDashboard : page ? fromPage : null;
  if (!table || !Object.hasOwn(table, msg.type)) return; // unknown sender or request: ignored
  table[msg.type](msg, sender).then((r) => reply(r ?? { ok: true }), () => reply({ ok: false }));
  return true;
});

/* ---------- Chrome events ---------- */
chrome.action.onClicked.addListener(async () => {
  const [open] = (await chrome.runtime.getContexts({ contextTypes: ["TAB"] })).filter((c) => c.documentUrl?.startsWith(DASHBOARD));
  if (!open) return chrome.tabs.create({ url: DASHBOARD });
  await chrome.windows.update(open.windowId, { focused: true });
  await chrome.tabs.update(open.tabId, { active: true });
});
chrome.notifications.onClicked.addListener((id) => { const m = /^chat_(\d+)_/.exec(id); if (m) goTo(Number(m[1])); chrome.notifications.clear(id); });
chrome.tabs.onRemoved.addListener((id) => {
  forget(id);
  inSession("places", (all) => { delete all[id]; });
  inSession("widgetTabs", (all) => { for (const k of Object.keys(all)) if (all[k] === id) delete all[k]; });
});
const seenOnScreen = async (windowId) => { for (const t of await onScreen(windowId)) await seen(t.id); };
chrome.tabs.onActivated.addListener(({ windowId }) => seenOnScreen(windowId));
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) await seenOnScreen(windowId);
});

async function checkTabs(again = false) {
  const { chats = {} } = await chrome.storage.session.get("chats");
  for (const [id, c] of Object.entries(chats)) if (c.site !== GITHUB.id && !(await ping(Number(id), again))) await forget(Number(id));
  await findGitHub();
}

const TICK = "minute";
chrome.alarms.onAlarm.addListener(async ({ name }) => {
  if (name !== TICK) return;
  await checkTabs();
  const s = await settings();
  if (!s.reminders.on || quietNow(s)) return;
  const due = await withChats((chats) => Object.values(chats).filter((c) => {
    const wanted = (c.status === "attention" && s.reminders.attention) || (c.status === "done" && s.reminders.done);
    if (!wanted || c.seen || (s.reminders.max && c.reminders >= s.reminders.max) || Date.now() - (c.remindedAt || c.since) < s.reminders.every * 60000) return false;
    c.remindedAt = Date.now(); c.reminders++;
    return true;
  }).map((c) => ({ ...c })));
  for (const c of due) if (await lookingAt(c.tabId)) await seen(c.tabId); else await alertFor(c, "reminder");
});

async function setUp() {
  if (!(await chrome.alarms.get(TICK))) await chrome.alarms.create(TICK, { periodInMinutes: 1 });
  // Earlier builds saved the words on cards. They aren't saved any more, so what is left of them goes.
  if (await mayWrite()) await chrome.storage.local.remove(Object.keys(await chrome.storage.local.get(null)).filter((k) => k.startsWith("meta:")));
}
chrome.runtime.onStartup.addListener(setUp);
/** Runs after an install, an update, and going back to an older version. Nothing in your library or on your pages is replaced or removed. */
chrome.runtime.onInstalled.addListener(() => inTurn(async () => {
  await upgrade();
  const saved = await chrome.storage.local.get(null);
  if (savedBy(saved) === "nobody") await chrome.storage.local.set({ settings: clean.settings({}), ...firstPage(), ...saved, schema: SHAPE });
  await setUp();
}));
