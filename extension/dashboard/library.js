/** dashboard/library.js: the sidebar. A tab each for notes, diagrams, prompts and sticky notes, all in folders you can order. */
import { $, el, icon, iconButton, setIcon, toast, dialog, confirm, field, pastMiddle } from "./ui.js";
import { state, save, remove, newId, inOrder } from "../lib/store.js";
import { openItem, editItem, deleteItem, newItem, addNote, addSticky, pasteDiagram, folderChoice, foldersFor, drawPage } from "./pages.js";
import { downloadItem } from "./files.js";
import { KINDS, kindOf, titleOf } from "./kinds.js";
const ITEM = "text/x-aiscc-item", FOLDER = "text/x-aiscc-folder";
let kind = "note";

const itemsIn = (folder) => inOrder(state.items).filter((i) => kindOf(i) === kind && (state.folders.has(i.folder) ? i.folder : "") === folder);
/** Puts `thing` beside `target` (before it, or after it), or last, and renumbers the list, saving only what changed. */
function place(type, list, thing, target, after = false) {
  const next = list.filter((x) => x !== thing), at = target ? next.indexOf(target) + (after ? 1 : 0) : -1;
  next.splice(at < 0 ? next.length : at, 0, thing);
  next.forEach((x, i) => { if (x.order !== i + 1 || x === thing) { x.order = i + 1; save(type, x); } });
}
function moveItem(id, folder, target, after) { const i = state.items.get(id); if (!i || i === target || kindOf(i) !== kind) return; i.folder = folder; place("item", itemsIn(folder), i, target, after); drawLibrary(); }

const drop = (types, act) => ({
  ondragover: (e) => { if (types.some((t) => e.dataTransfer.types.includes(t))) { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add("over"); } },
  ondragleave: (e) => e.currentTarget.classList.remove("over"),
  ondrop: (e) => { e.currentTarget.classList.remove("over"); for (const t of types) { const id = e.dataTransfer.getData(t); if (id) { e.preventDefault(); e.stopPropagation(); act(t, id, pastMiddle(e)); return; } } }
});

/** The only place that touches the clipboard. It puts your own text there, when you click. Reading it would need a permission, and there is none. */
async function copyPrompt(item) {
  if (!item.body.trim()) return toast("This prompt is empty, so nothing was copied.");
  try { await navigator.clipboard.writeText(item.body); toast(`Copied “${titleOf(item)}”.`); }
  catch { toast("Chrome didn't allow copying. Open the prompt with its edit icon and copy the text there."); }
}

function row(item) {
  const name = titleOf(item), prompt = item.kind === "prompt";
  return el("li", { class: "row-item", draggable: true, "data-id": item.id, ondragstart: (e) => { e.dataTransfer.setData(ITEM, item.id); e.dataTransfer.effectAllowed = "copyMove"; }, ...drop([ITEM], (_t, id, after) => moveItem(id, item.folder, item, after)) },
    el("button", { type: "button", class: "open", ...(item.color && { "data-color": item.color }), tip: prompt ? "Copy this prompt" : "Open on this page", onclick: () => (prompt ? copyPrompt(item) : openItem(item.id)) }, icon(KINDS[kind].icon), el("span", { textContent: name })),
    iconButton("download", `Download ${name} as MD file`, () => downloadItem(item), { class: "plain get", tip: "Download as MD file" }),
    item.kind === "sticky" ? el("button", { type: "button", class: "plain more", textContent: "…", tip: "Rename, move or delete", "aria-label": `Rename, move or delete ${name}`, onclick: () => editSticky(item) })
      : iconButton("pencil", `Edit ${name}`, () => editItem(item.id), { class: "plain edit", tip: `Edit this ${KINDS[kind].one}` }));
}

export function drawLibrary() {
  for (const b of $("kinds").children) b.setAttribute("aria-selected", String(b.value === kind));
  setIcon($("newItem"), KINDS[kind].add, KINDS[kind].addLabel);
  const find = $("find").value.trim().toLowerCase(), list = $("library");
  if (find) {
    const hits = inOrder(state.items).filter((i) => kindOf(i) === kind && `${i.title}\n${i.body}`.toLowerCase().includes(find));
    return list.replaceChildren(...(hits.length ? hits.map(row) : [el("li", { class: "soft", textContent: "Nothing matches." })]));
  }
  const folders = foldersFor(kind);
  const loose = itemsIn("");
  list.replaceChildren(
    ...folders.map((f) => {
      const inside = itemsIn(f.id);
      return el("li", { class: "folder" },
        el("div", { class: "folder-head", draggable: true, ondragstart: (e) => { e.stopPropagation(); e.dataTransfer.setData(FOLDER, f.id); }, ...drop([ITEM, FOLDER], (t, id, after) => { if (t === ITEM) { f.open = true; save("folder", f); moveItem(id, f.id); } else if (id !== f.id && state.folders.has(id)) { place("folder", folders, state.folders.get(id), f, after); drawLibrary(); } }) },
          el("button", { type: "button", class: "open", "aria-expanded": String(f.open), onclick: () => { f.open = !f.open; save("folder", f); drawLibrary(); } }, f.name, el("span", { class: "count", textContent: String(inside.length) })),
          el("button", { type: "button", class: "plain more", textContent: "…", tip: "Rename or delete this folder", "aria-label": `Rename or delete the folder ${f.name}`, onclick: () => editFolder(f) })),
        f.open ? el("ul", {}, inside.length ? inside.map(row) : el("li", { class: "soft", textContent: "Empty. Drag something here." })) : null);
    }),
    el("li", { class: "loose", ...drop([ITEM], (_t, id) => moveItem(id, "")) }, el("ul", {}, loose.map(row)), !loose.length && !folders.length ? el("p", { class: "soft hint", textContent: `No ${KINDS[kind].name.toLowerCase()} yet.` }) : null, folders.length ? el("p", { class: "soft hint", textContent: "Drop here to take something out of its folder." }) : null)
  );
}

/** A sticky note has no room for a title on the page, so it is set here. */
async function editSticky(item) {
  const title = el("input", { value: item.title }), folder = folderChoice("sticky", item.folder);
  const done = await dialog("Sticky note", [field("Title (its first line is used if this is empty)", title), field("Folder", folder)], [["Delete", "delete", "danger"], ["Cancel", null], ["Save", "save", "primary"]], { onOpen: () => title.select() });
  if (done === "save") { item.title = title.value.trim(); item.folder = folder.value; save("item", item); drawLibrary(); drawPage(); }
  if (done === "delete") deleteItem(item);
}
async function editFolder(f) {
  const name = el("input", { value: f.name, required: true });
  const done = await dialog("Folder", [field("Name", name)], [["Delete folder", "delete", "danger"], ["Cancel", null], ["Save", "save", "primary"]], { onOpen: () => name.select() });
  if (done === "save") { f.name = name.value.trim() || f.name; save("folder", f); }
  if (done === "delete" && await confirm(`Delete the folder “${f.name}”?`, "What is inside stays in the library, outside any folder.", "Delete folder")) {
    for (const i of state.items.values()) if (i.folder === f.id) { i.folder = ""; save("item", i); }
    await remove("folder", f.id);
  }
  drawLibrary();
}

export function showKind(next) { kind = next; $("find").value = ""; drawLibrary(); }
export function startLibrary() {
  $("kinds").append(...Object.entries(KINDS).map(([value, k]) => el("button", { type: "button", role: "tab", value, tip: `Show ${k.name.toLowerCase()}`, "aria-label": k.name, onclick: () => showKind(value) }, icon(k.icon), el("span", { textContent: k.name }))));
  $("newFolder").append(icon("folderAdd")); $("upload").prepend(icon("upload"));
  $("find").addEventListener("input", drawLibrary);
  $("newItem").addEventListener("click", () => ({ note: () => addNote(), prompt: () => addNote("prompt"), diagram: pasteDiagram, sticky: addSticky })[kind]());
  $("newFolder").addEventListener("click", async () => {
    const name = el("input", { required: true, placeholder: "Folder name" });
    if (await dialog("New folder", [field("Name", name)], [["Cancel", null], ["Create folder", "yes", "primary"]], { onOpen: () => name.focus() }) !== "yes") return;
    const f = { id: newId(), kind, name: name.value.trim() || "Folder", order: Math.max(0, ...[...state.folders.values()].map((x) => x.order)) + 1, open: true };
    save("folder", f); drawLibrary();
  });
  $("importFiles").addEventListener("change", async (e) => {
    const files = [...e.target.files]; e.target.value = "";
    let added = 0; const went = new Set();
    for (const f of files) {
      const text = f.size <= 2_000_000 ? await f.text() : null;
      if (text === null || /\u0000/.test(text)) { toast(`${f.name} was not added: ${text === null ? "it is larger than 2 MB" : "it isn't a text file"}.`); continue; }
      went.add(kindOf(newItem(kind === "diagram" ? "note" : kind, { title: f.name.replace(/\.(md|markdown|mmd|txt|svg)$/i, ""), body: text }))); added++;
    }
    if (added) toast(`${added} ${added === 1 ? "file" : "files"} added to the library, under ${[...went].map((k) => KINDS[k].name).join(" and ")}.`);
    if (went.size === 1 && !went.has(kind)) showKind([...went][0]);
  });
  drawLibrary();
}
export { ITEM };
