/**
 * dashboard/board.js: the Kanban board. It updates by itself whenever background.js records a change.
 * A card you are typing in keeps its place until you leave it.
 * A GitHub tab has a card too, if you allowed that in Settings. "chat" below then means that tab.
 */
import { el, ago, icon, iconButton, setIcon } from "./ui.js";
import { state } from "../lib/store.js";
import { openPaste } from "./files.js";
import { beside, whenBesideCloses } from "./beside.js";
import { showTip, offerReopen } from "./closing.js";

const COLUMNS = [["attention", "Needs you"], ["done", "Finished"], ["working", "Working"], ["parked", "Idle"]];
let chats = {}, temps = {}; // both are kept by background.js, in Chrome's memory
const boards = new Set();
const unsent = new Set();
const ask = (msg) => chrome.runtime.sendMessage(msg).catch(() => ({ ok: false }));
const flushTemps = () => { for (const fn of [...unsent]) fn(); };
const isGitHub = (c) => c?.site === "github";
/** What stands at the top right of a card: for a run on GitHub how it went, for a chat the button it waits on. */
function sinceText(c) {
  if (!isGitHub(c)) return c.status === "attention" && c.detail ? `waiting on “${c.detail}”, ${ago(c.since)}` : ago(c.since);
  return c.detail ? `${c.detail.startsWith("unknown:") ? "no result yet" : c.detail}, ${ago(c.since)}` : ago(c.since);
}
const tempOf = (key) => temps[key] || { name: "", muted: false };

/** The chat beside the page, as last seen. Its tile is gone by the time Chrome says that its tab was closed. */
let open = null;
const keepOpen = () => { const c = chats[beside()]; if (c) open = { id: c.tabId, key: c.key, name: c.title || c.label }; };

export async function startBoards() {
  ({ chats = {}, temps = {} } = await chrome.storage.session.get(["chats", "temps"]));
  whenBesideCloses((id) => { if (open?.id === id && open.key.startsWith("https://")) offerReopen(open.name, open.key); }); // a new chat has no address to go back to
  chrome.storage.session.onChanged.addListener((c) => { if (c.chats) chats = c.chats.newValue || {}; if (c.temps) temps = c.temps.newValue || {}; if (c.chats || c.temps) refreshBoards(); });
  addEventListener("pagehide", flushTemps);
  setInterval(refreshBoards, 15000);
}
export function refreshBoards() { keepOpen(); for (const b of boards) if (b.root.isConnected) b.draw(); else boards.delete(b); }

function card(tabId) {
  const now = () => chats[tabId];
  let timer = 0, key = ""; // key: the chat whose temporary name is in the box
  const send = () => { clearTimeout(timer); timer = 0; unsent.delete(send); ask({ type: "SET_TEMP", tabId, key, patch: { name: temp.value } }); };
  const site = el("span", { class: "site" }), since = el("span", { class: "since" });
  // The name comes from the AI's own site and follows it. Pointing at one that doesn't fit shows all of it.
  const name = el("strong", { class: "card-name", onpointerover: () => { if (name.scrollHeight > name.clientHeight + 1) name.dataset.tip = name.textContent; else delete name.dataset.tip; } });
  const temp = el("textarea", { class: "card-temp", rows: 1, placeholder: "Name (temp)", "aria-label": "Your temporary name for this chat", oninput: () => { clearTimeout(timer); unsent.add(send); timer = setTimeout(send, 300); }, onblur: () => { temp.scrollTop = 0; } });
  const title = () => now()?.title;
  const mute = iconButton("bell", "", () => ask({ type: "SET_TEMP", tabId, key, patch: { muted: mute.getAttribute("aria-pressed") !== "true" } }));
  const goText = el("span"), goIcon = el("span", { class: "go-icon" });
  const go = el("button", { type: "button", class: "go", onclick: async () => {
    if (timer) send();
    if (beside() === tabId) return ask({ type: "PUT_BACK" });
    if (!(await ask({ type: "GO_TO", tabId, beside: state.settings.openIn === "beside" })).beside) return;
    if (isGitHub(now())) showTip("page"); else { openPaste(title(), { byItself: true }); showTip(); }
    setTimeout(() => root.scrollIntoView({ block: "nearest", inline: "nearest" }), 500); // the page has become narrow, so its tile may have moved out of sight
  } }, goIcon, goText);
  const full = el("button", { type: "button", class: "full", tip: "Open in full tab", "aria-label": "Open in full tab", onclick: () => { if (timer) send(); ask({ type: "FULL_TAB", tabId }); } }, icon("fullTab"), el("span", { textContent: "Full tab" }));
  const root = el("article", { class: "card", draggable: true, ondragstart: (e) => { if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && root.contains(document.activeElement)) return e.preventDefault(); e.dataTransfer.setData("text/x-aiscc-chat", String(tabId)); } },
    el("div", { class: "card-top" }, site, since), name, temp,
    el("div", { class: "card-acts" }, mute, iconButton("noteAdd", "Create new MD file", () => openPaste(title())), el("div", { class: "card-go" }, full, go)));
  return { root, update() {
    const c = now();
    if (c.key !== key) { // this tab turned to another chat, which has its own temporary name, even if the cursor is still in the box
      if (timer && !key.startsWith("new:")) send();
      key = c.key; if (!timer) temp.value = tempOf(key).name;
    } else if (document.activeElement !== temp && !timer) temp.value = tempOf(key).name;
    const { muted } = tempOf(key);
    root.dataset.status = c.status; root.dataset.site = c.site;
    site.textContent = c.label;
    since.textContent = sinceText(c); if (c.detail?.startsWith("unknown:")) since.dataset.tip = `GitHub shows the icon “${c.detail.slice(8)}”. If the run is going or has ended, please report that name.`; else delete since.dataset.tip;
    if (name.textContent !== c.title) name.textContent = c.title;
    const it = isGitHub(c) ? "page" : "chat"; setIcon(mute, muted ? "bellOff" : "bell", `${muted ? "Unmute" : "Mute"} this ${it}`); mute.setAttribute("aria-pressed", String(muted));
    const here = beside() === c.tabId; root.dataset.beside = here ? "yes" : "no"; if (here) root.setAttribute("aria-current", "true"); else root.removeAttribute("aria-current");
    const tab = state.settings.openIn === "tab", pic = here ? "close" : tab ? "fullTab" : "beside";
    goText.textContent = `${here ? "Close" : "Go to"} ${it}`; if (goIcon.firstChild?.dataset.name !== pic) goIcon.replaceChildren(icon(pic));
    go.dataset.tip = here ? "Close it here. Its tab stays open" : tab ? `Open this ${it}'s tab` : "Open beside the board"; go.setAttribute("aria-label", goText.textContent); full.hidden = !here;
  } };
}

export function board() {
  const cards = new Map(), columns = new Map();
  const grid = el("div", { class: "board" }, COLUMNS.map(([key, title]) => {
    const count = el("span", { class: "count" }), list = el("div", { class: "cards" });
    const col = el("section", { class: "column", "data-column": key, "aria-label": title,
      ondragover: (e) => { if (e.dataTransfer.types.includes("text/x-aiscc-chat")) { e.preventDefault(); e.stopPropagation(); col.classList.add("over"); } },
      ondragleave: () => col.classList.remove("over"),
      ondrop: (e) => { const id = e.dataTransfer.getData("text/x-aiscc-chat"); col.classList.remove("over"); if (id) { e.preventDefault(); e.stopPropagation(); ask({ type: "SET_STATUS", tabId: Number(id), status: key }); } }
    }, el("h3", {}, el("span", { textContent: title }), count), list);
    columns.set(key, { list, count });
    return col;
  }));
  const empty = el("div", { class: "empty" }, el("p", { textContent: "No AI chats are open. Open one and its card appears here." }),
    el("div", { class: "row" }, [["Claude Code", "https://claude.ai/code"], ["Codex", "https://chatgpt.com/codex"], ["Gemini", "https://gemini.google.com/"]].map(([t, url]) => el("button", { type: "button", textContent: `Open ${t}`, onclick: () => chrome.tabs.create({ url }) }))),
    el("p", { class: "soft", textContent: "Is one open already? Reload its tab once. That is needed after installing or updating the extension." }));
  const root = el("div", { class: "board-box" }, grid, empty);

  function draw() {
    const list = Object.values(chats).sort((a, b) => b.since - a.since);
    empty.hidden = list.length > 0; grid.hidden = list.length === 0;
    for (const [id, c] of cards) if (!chats[id]) { c.root.remove(); cards.delete(id); }
    for (const c of list) {
      let mine = cards.get(String(c.tabId));
      if (!mine) cards.set(String(c.tabId), (mine = card(c.tabId)));
      mine.update();
    }
    // Moving a card would interrupt your typing, so the card you are in stays put and the others are placed around it.
    const busy = [...cards.values()].map((c) => c.root).find((r) => r.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) || null;
    for (const [key, { list: box, count }] of columns) {
      const want = list.filter((c) => c.status === key).map((c) => cards.get(String(c.tabId)).root);
      count.textContent = String(want.length); box.parentElement.classList.toggle("bare", want.length === 0);
      if (busy?.parentElement === box) {
        const at = want.indexOf(busy), rest = want.filter((r) => r !== busy);
        for (const r of [...box.children]) if (r !== busy && !want.includes(r)) r.remove();
        rest.forEach((r, i) => (i < at ? box.insertBefore(r, busy) : box.append(r)));
      } else {
        const rest = want.filter((r) => r !== busy || !busy.parentElement);
        if (rest.length !== box.children.length || rest.some((r, i) => box.children[i] !== r)) box.replaceChildren(...rest);
      }
    }
  }
  grid.addEventListener("focusout", () => setTimeout(draw, 0));
  const me = { root, draw };
  boards.add(me); draw();
  return root;
}
