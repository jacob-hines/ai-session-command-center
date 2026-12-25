/**
 * dashboard/help.js: the ? button. What is new, how to do each thing, and the shortcuts, which Settings shows as well.
 * A new feature needs a row in HOW. A new version needs its own NEWS. docs/HOW-TO-USE.md says the same at more length.
 */
import { $, el, icon, dialog, CMD } from "./ui.js";
import { state, save } from "../lib/store.js";
import { toggleSide } from "./settings.js";
import { sideOpen } from "./beside.js";

const VERSION = chrome.runtime.getManifest().version;
const NEWS = [
  "**GitHub Actions on the board.** A run is Working, Finished or Needs you, with sounds of its own. Switch it on in **Settings**, under **GitHub**.",
  "**Widgets.** Open any website beside the board with one click, and keep it on a page or in the top row.",
  "**Notes take shape while you type,** with headings, lists and boxes you can tick. Sticky notes too.",
  "**Favorites and sorting** in the library: the star, and the button beside the search box.",
  "**Notes and diagrams reopen at their last size,** and the board fills the width beside a chat."
];
/** The picture, the question, the answer. Two stars on either side make words stand out. */
const HOW = [
  ["board", "See which chat needs me", "Every open Claude, ChatGPT and Gemini chat has a card, and it moves by itself. Press the first icon above the page if there is no board. **A chat is missing?** Reload its tab once. That is needed after installing or updating."],
  ["beside", "Answer a chat without leaving the board", "Press **Go to chat** on its card. The chat opens beside the board. When you are done, press **Close chat** on the card. Don't use Chrome's own small × on the chat: it closes the whole tab."],
  ["tidy", "See my GitHub Actions on the board", "Open **Settings**, then **GitHub**, and tick **Show GitHub tabs on the board**. Then open the page of a run and leave its tab open. Its card moves when the run passes or fails."],
  ["widgetAdd", "Open a website from here", "Press **New widget**, the last of the five icons on the left above the page, and type the address. Click the widget to open the site beside the page, and again to close it. **Drag it to the top row** to have it on every page. The arrow beside its name has more."],
  ["noteAdd", "Write a note", "Press **New note**. Type **##** and a space for a heading, **-** and a space for a list, **[]** and a space for a box to tick, and two stars around words to make them bold. **View** shows it without the signs."],
  ["checklist", "Make a checklist", `Type **[]** and a space, or press the checklist icon at the top of the note. Enter adds the next box, and Enter on an empty one ends the list. Click a box to tick it, in Edit and in View, or press **${CMD} Enter**.`],
  ["diagramAdd", "Draw a diagram from an AI's answer", "Press **Paste a diagram** and paste the whole answer or only the code. If it can't be drawn, it says why, so you can ask the AI to correct it."],
  ["download", "Keep an AI's reply as a file or a note", "Copy the reply. Press the page icon on the chat's card, paste, and press **Download**. From a widget, the same icon saves it as a note in the widget's folder."],
  ["star", "Keep something on top", "Point at a note, diagram, prompt, sticky note or folder in the library and press its **star**. It then comes first in its list."],
  ["sort", "Sort the library", "Press the button beside the search box: your own order, by date changed or by date created. There you can also stop favorites from coming first."],
  ["prompt", "Reuse a prompt", "Open the **Prompts** tab in the library and click a prompt. Its text is copied, ready to paste into any chat."],
  ["folderAdd", "Put things in folders", "Press **Create new folder** at the bottom of the library, then drag things onto it. A folder shows up under every tab it holds something for."],
  ["plus", "Make another page", "Press the **+** after the pages at the top. Double-click a page's name to rename or delete it, and drag it to reorder."],
  ["fullTab", "Move and resize windows", "Drag the top bar to move, and any corner to resize. **Tidy up**, the squares at the top right, puts them in rows. Each opens next time at the size you left it."],
  ["trash", "Close something, or delete it", "**×** or Escape only takes it off the page: it stays in the library. The **bin** deletes it for good, after asking."],
  ["bell", "Change or silence the sounds", "**Settings** has a sound for each AI, quiet hours and reminders. The bell on a card mutes only that one, and **Alerts on** at the top mutes everything."],
  ["upload", "Back up my notes", "Everything is kept only in this Chrome profile. In **Settings**, under **Backup**, press **Download backup** once a week and before every update."]
];
const rich = (text) => text.split("**").map((t, i) => (i % 2 ? el("b", { textContent: t }) : t));

/* ---------- shortcuts ---------- */
/** The keys, what they do, and what you see after a click on the row. docs/HOW-TO-USE.md has the same list. */
const SHORTCUTS = [
  [[CMD, "1"], "Go to the board", `Works from any tab, as long as the Command Center is the first tab in the window. Drag its tab to the far left, or right-click it and choose Pin.`],
  [[CMD, "2"], "Go to the chat beside the board", "That chat is the second tab while it is open beside the board. The cursor goes back to it, so you can reply."],
  [[CMD, "1", "then", "Esc"], "Close the chat, keep its card", `Or click an empty part of the board, then press Esc. While the cursor is in the chat, Esc goes to the chat's own site instead.`],
  [["Esc"], "Close the selected note, prompt, diagram or sticky note", "The selected one has an outline. It stays in your library, and Reopen shows for 5 seconds. If a chat is open too, press Esc again to close that. Esc also closes Settings and pop-ups."],
  [["Shift", "Enter"], "Download what you pasted", "In the Paste to MD box. Enter alone makes a new line. If you opened the box from a widget, it saves a note instead."],
  [[CMD, "Enter"], "Tick or untick a line", "While you write in a note or sticky note, on a line with a box."],
  [["/"], "Search the library", "Opens the library if it is hidden. Not while you are typing somewhere."],
  [["?"], "Open Help", "What is new, and how to do each thing. Not while you are typing somewhere."],
  [["← ↑ ↓ →"], "Move a window", "Click the window's top bar first. Hold Shift with the arrow keys to change its size."]
];
export const shortcutRows = () => el("div", { class: "keys" }, SHORTCUTS.map(([keys, what, more]) => el("details", { name: "keys" },
  el("summary", {}, el("span", { class: "combo" }, keys.map((k) => (k === "then" ? el("span", { class: "soft", textContent: k }) : el("kbd", { textContent: k })))), el("span", { textContent: what })), el("p", { class: "soft", textContent: more }))));

/* ---------- the page itself ---------- */
export async function openHelp() {
  const s = state.settings; if (s.newsSeen !== VERSION) { s.newsSeen = VERSION; save("settings", s); drawNews(); }
  const rows = HOW.map(([pic, ask, answer]) => el("details", { name: "how" }, el("summary", {}, icon(pic), el("span", { textContent: ask })), el("p", {}, rich(answer))));
  const nothing = el("p", { class: "soft", hidden: true, textContent: "Nothing here has that word. The full guide is docs/HOW-TO-USE.md, on the project's page." });
  const find = el("input", { type: "search", class: "help-find", placeholder: "Type a word, such as widget or sound", "aria-label": "Search Help", oninput: () => {
    const word = find.value.trim().toLowerCase(); let left = 0;
    rows.forEach((r, i) => { r.hidden = !`${HOW[i][1]} ${HOW[i][2]}`.toLowerCase().includes(word); if (!r.hidden) left++; }); nothing.hidden = left > 0;
  } });
  await dialog("Help", [
    el("section", {}, el("h3", { textContent: "How do I" }), find, el("div", { class: "how" }, rows), nothing),
    el("section", {}, el("h3", { textContent: `New in ${VERSION}` }), el("ul", { class: "news" }, NEWS.map((n) => el("li", {}, rich(n))))),
    el("section", {}, el("h3", { textContent: "Shortcuts" }), el("p", { class: "soft", textContent: "Click one to read more." }), shortcutRows())
  ], [["Close", null]], { wide: true, closer: "Close Help", nav: true, onOpen: () => find.focus() });
}
/** A dot on the ? until you have opened the news of this version. */
export function drawNews() { $("openHelp").dataset.news = state.settings.newsSeen === VERSION ? "no" : "yes"; }

export function startHelp() {
  drawNews();
  addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.isComposing || !["?", "/"].includes(e.key)) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector("dialog[open], .menu:popover-open")) return;
    e.preventDefault();
    if (e.key === "?") return openHelp();
    if (!sideOpen(state.settings.sidebar)) toggleSide();
    $("find").focus();
  });
}
