/**
 * dashboard/files.js: makes .md files. The text is only ever what you pasted yourself or saved in the library.
 * It never looks at the clipboard: you press Command-V, and the box receives the text like any other text box.
 */
import { $, el, toast, iconButton, MAC } from "./ui.js";
import { KINDS, kindOf, titleOf } from "./kinds.js";
import { newItem } from "./pages.js";
const { DiagramSource } = globalThis;
const LONGEST = 180; // bytes. A Mac allows 255, and Chrome may add " (1)"

/** Universal time to the second: 2026-12-24T08-15-30Z. A file name can't hold ":" on every computer, so there are dashes. */
export const stamp = () => `${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}Z`;

/** "pasted-" and "Import job" become "pasted-Import job 2026-12-24T08-15-30Z.md". Only what a file name can't hold is replaced. */
export function fileName(prefix, name, time = stamp()) {
  const base = String(name ?? "").normalize("NFC").replace(/\.(?:md|markdown)\s*$/i, "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, " ").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ").trim();
  const size = new TextEncoder();
  let short = "";
  for (const { segment } of new Intl.Segmenter().segment(base)) { if (size.encode(short + segment).length > LONGEST) break; short += segment; }
  return `${prefix}-${short.replace(/[. ]+$/, "") || "untitled"} ${time}.md`;
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  el("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ---------- Paste to MD: a box at the bottom of the page, so you can work in the chat beside it ---------- */
let closing = 0, unasked = false; // unasked: it opened by itself, because a chat was opened
const box = () => $("paste").querySelector("textarea");
export function closePaste() { clearTimeout(closing); $("paste").hidden = true; $("paste").replaceChildren(); }

/**
 * byItself: opened because a chat was opened. It then leaves the cursor alone, and never touches text you haven't downloaded yet.
 * into: { folder, name }, when it was opened from a widget. The text then goes into the library, in that folder. Downloading is still possible.
 */
export function openPaste(chatName, { byItself = false, into = null } = {}) {
  clearTimeout(closing);
  const kept = box()?.value || "";
  if (byItself && kept.trim()) return;
  unasked = byItself && (unasked || !box());
  const soon = fileName("pasted", chatName, "[date and time]"); // the time is that of the download
  const text = el("textarea", { class: "paste", spellcheck: false, value: kept, "aria-label": "Text for the file", placeholder: `Press ${MAC ? "Command" : "Ctrl"}-V to paste`, onkeydown: (e) => {
    if (e.key === "Escape") { e.stopPropagation(); closePaste(); } // only this box. The next Escape closes the chat
    if (e.key === "Enter" && e.shiftKey && !e.isComposing) { e.preventDefault(); if (!e.repeat) (into ? keep : make)(); } // Enter alone is a new line
  } });
  const title = into && el("input", { class: "paste-title", placeholder: "Name (its first line if left empty)", "aria-label": "Name of the note" });
  const keep = () => {
    if (!text.value.trim()) { toast("Nothing was pasted, so nothing was saved."); return text.focus(); }
    const item = newItem("note", { title: title.value.trim() || DiagramSource.titleFor(text.value), body: text.value, folder: into.folder });
    closePaste(); toast(`Saved “${titleOf(item)}” in the library, under ${KINDS[kindOf(item)].name}${into.name ? `, in ${into.name}` : ""}.`);
  };
  const make = () => {
    if (!text.value.trim()) { toast("Nothing was pasted, so no file was made."); return text.focus(); }
    const file = fileName("pasted", chatName);
    download(file, text.value);
    // It stays for 5 seconds so you can read the name, and is then gone. The text itself is kept only in the file.
    $("paste").replaceChildren(el("p", { class: "made", role: "status" }, el("strong", { textContent: file }), " is in your Downloads. To attach it, drag it into the chat from the Downloads icon at the top right of Chrome."));
    closing = setTimeout(closePaste, 5000);
  };
  $("paste").replaceChildren(
    el("div", { class: "paste-head" }, el("strong", { textContent: "Paste to MD" }), ...(into
      ? [el("span", { class: "soft file-name", textContent: into.name ? `Goes into “${into.name}”` : "Goes into the library" }), title, el("button", { type: "button", tip: "Download it as an MD file instead", onclick: make }, "Download"), el("button", { type: "button", class: "primary", tip: "Save it as a note in the library", onclick: keep }, "Save", el("kbd", { textContent: "Shift + Enter" }))]
      : [el("span", { class: "soft file-name", textContent: soon, tip: soon }), el("button", { type: "button", class: "primary", tip: "Download it as an MD file", onclick: make }, "Download", el("kbd", { textContent: "Shift + Enter" }))]), iconButton("close", "Close without a file", closePaste, { class: "plain" })), text);
  $("paste").hidden = false;
  if (!byItself) text.focus();
}

/** The chat beside the board is gone. A box that opened by itself and is still empty goes with it. */
export function closeUnusedPaste() { if (unasked && box() && !box().value.trim()) closePaste(); }

/**
 * Something from the library as a file, exactly as saved. The one addition: bare Mermaid code, and drawings made of
 * characters, get the fence other Markdown apps need to show them.
 */
export function downloadItem(item) {
  const kind = item.kind === "note" ? DiagramSource.kind(item.body) : "", fenced = kind === "mermaid" || kind === "text";
  const text = fenced ? `${DiagramSource.toMarkdown(item.body).replace(/^(`+)text-diagram\n/, "$1text\n")}\n` : item.body;
  if (!text.trim()) return toast("It is empty, so no file was made.");
  const name = fileName(kindOf(item), titleOf(item));
  download(name, text);
  toast(`Downloaded “${name}”.`);
}
