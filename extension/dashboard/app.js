/** dashboard/app.js: starts the dashboard and connects its parts. */
import { $, el, icon, toast } from "./ui.js";
import { load, waitForFirstPage, state, onOutsideChange, onSaveProblem, save, firstPage, savedBy, upgrade } from "../lib/store.js";
import { startBoards, refreshBoards } from "./board.js";
import { showPage, drawPage, drawTabs, addBoard, addNote, addSticky, pasteDiagram, newPage, editPage, tidy, openItem, whenItemChanged, rearrange, startSelecting } from "./pages.js";
import { startLabels } from "./labels.js";
import { startLibrary, drawLibrary, showKind, ITEM } from "./library.js";
import { applySettings, openSettings, toggleAlerts, toggleSide, toggleTheme } from "./settings.js";
import { startBeside, whenBesideChanges } from "./beside.js";
import { startClosing } from "./closing.js";
import { startWidgets, newWidget, moveWidget, drawWidgets, WIDGET } from "./widgets.js";
import { openHelp, startHelp, drawNews } from "./help.js";

/** What is saved was made by a version this one doesn't know. Say so, and touch nothing. */
function refuse() {
  document.body.replaceChildren(el("div", { class: "stopped", role: "alert" },
    el("h1", { textContent: "Your notes are safe, but this version can't read them" }),
    el("p", { textContent: "A different version of Command Center saved them, most likely a newer one. To protect them, this version has changed nothing." }),
    el("p", { textContent: "Put the newer version's folder back and press the round arrow on its card at chrome://extensions. Everything will be there again." }),
    el("p", {}, el("strong", { textContent: "Don't press Remove." }), " That deletes your notes.")));
}

async function start() {
  onSaveProblem(toast);
  await load();
  await waitForFirstPage();
  if (!state.pages.size) { const p = Object.values(firstPage()).find((x) => x.windows); p.windows = p.windows.filter((w) => w.type === "board"); save("page", p); }

  // The buttons come first, and each part starts on its own. If one part fails, Settings and the backup still work.
  for (const [id, act] of Object.entries({ addBoard, addDiagram: () => pasteDiagram(), addNote: () => addNote("note"), addSticky, addWidget: newWidget, tidy, newPage, editPage, openSettings, openHelp, alerts: toggleAlerts, toggleSide, toggleTheme, logo: openSettings })) $(id).addEventListener("click", act);
  let failed = false;
  const part = async (begin) => { try { await begin(); } catch (e) { failed = true; console.error(e); } };
  await part(() => { for (const b of document.querySelectorAll("[data-icon]")) b.prepend(icon(b.dataset.icon)); });
  await part(startLabels);
  await part(startSelecting);
  await part(startBeside);
  await part(startClosing);
  await part(startBoards);
  await part(applySettings);
  await part(() => { whenItemChanged((_id, show) => (show ? showKind(show) : drawLibrary())); startLibrary(); });
  await part(() => showPage(location.hash.slice(1)));
  await part(startWidgets);
  await part(startHelp);
  whenBesideChanges(() => { applySettings(); rearrange(); refreshBoards(); drawWidgets(); });
  if (failed) toast("Part of this page couldn't be shown. Your notes are still saved. Press Settings, then Download backup.");

  // Drag something from the library onto the page, or a widget from the top row
  $("desk").addEventListener("dragover", (e) => { const item = e.dataTransfer.types.includes(ITEM); if (item || e.dataTransfer.types.includes(WIDGET)) { e.preventDefault(); e.dataTransfer.dropEffect = item ? "copy" : "move"; } });
  $("desk").addEventListener("drop", (e) => {
    const id = e.dataTransfer.getData(ITEM), widget = e.dataTransfer.getData(WIDGET); if (!id && !widget) return;
    e.preventDefault();
    const r = $("mat").getBoundingClientRect(), at = (v) => Math.max(0, Math.round(v / 10) * 10), spot = { x: at(e.clientX - r.left - 60), y: at(e.clientY - r.top - 15) };
    if (widget) moveWidget(widget, false, spot); else openItem(id, spot);
  });

  // Something changed in another dashboard tab, or in the background
  let again = 0;
  onOutsideChange(() => {
    cancelAnimationFrame(again);
    again = requestAnimationFrame(() => {
      if (!state.pages.size) return; // a restore is halfway through
      applySettings(); drawTabs(); drawWidgets(); drawNews(); drawLibrary(); drawPage();
    });
  });
  setInterval(applySettings, 30000);
}

// A file dropped by accident must not replace the dashboard
addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "none"; } });
addEventListener("drop", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });

await upgrade().catch(console.error); // only does something right after an update from version 1.0, if the background hasn't yet
if (!["this version", "nobody"].includes(savedBy(await chrome.storage.local.get(null)))) refuse(); else await start();
document.documentElement.dataset.ready = "yes";
