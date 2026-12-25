/** dashboard/ui.js: small helpers every part uses. Text is always placed as text; Chrome blocks HTML injection here. */
export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    if (k === "class") n.className = v;
    else if (k === "tip") { n.dataset.tip = v; if (!props["aria-label"]) n.setAttribute("aria-description", v); } // shown by labels.js
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k in n && !k.startsWith("aria")) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids.flat(2).filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}

/** Line drawings on a 20 by 20 grid. They take the color of the text around them. */
const DOC = "M5 2.5h6.5l4 4v11H5z M11.5 2.5v4h4", DOC_OPEN = "M10.5 17.5H5v-15h6.5l4 4v3 M11.5 2.5v4h4", PLUS = "M15 12v6 M12 15h6", BUBBLE = "M3 3.5h14v10H9L5 17v-3.5H3z", LEAF = "M3 3h14v9l-5 5H3z M17 12h-5v5", BELL = "M5 14V9a5 5 0 0 1 10 0v5l1.5 1.5h-13z M8.3 17.5a1.8 1.8 0 0 0 3.4 0";
const ICONS = {
  note: `${DOC} M7.5 10h5.5 M7.5 13h5.5`, noteAdd: `${DOC_OPEN} ${PLUS}`,
  diagram: "M7 2.5h6V7H7z M2 13h6v4.5H2z M12 13h6v4.5h-6z M10 7v3 M5 13v-3h10v3", diagramAdd: `M7 2.5h6V7H7z M2 13h6v4.5H2z M10 7v3 M5 13v-3h10v.5 ${PLUS}`,
  prompt: `${BUBBLE} M6.5 7h7 M6.5 10h4`, promptAdd: `${BUBBLE} M10 5.8v5.4 M7.3 8.5h5.4`,
  sticky: LEAF, stickyAdd: `${LEAF} M8 5.7v5 M5.5 8.2h5`,
  bell: BELL, bellOff: `${BELL} M3 2.5l14.5 15`,
  folderAdd: `M10 15.5H2.5v-11h5l2 2.5h8v3 ${PLUS}`, upload: `${DOC} M10.2 15V9.6 M7.8 12l2.4-2.4 2.4 2.4`,
  download: "M10 3v9 M6.5 8.7l3.5 3.5 3.5-3.5 M4 16.5h12", board: "M3 3.5h14v13H3z M7.7 3.5v13 M12.3 3.5v13",
  beside: "M2.5 4h15v12h-15z M10.5 4v12 M12.8 8h2.7 M12.8 11h2.7", close: "M5 5l10 10 M15 5L5 15",
  fullTab: "M2.5 4h15v12h-15z M2.5 7.5h15 M7 4v3.5", trash: "M4 5.8h12 M8 5.8V3.5h4v2.3 M5.6 5.8l.7 11h7.4l.7-11 M8.6 8.8v5 M11.4 8.8v5",
  tidy: "M3 3.5h6v6H3z M11 3.5h6v6h-6z M3 11.5h6v5H3z M11 11.5h6v5h-6z", pencil: "M4 16l.8-3.2L13 4.6 15.4 7l-8.2 8.2z M11.5 6.1l2.4 2.4",
  star: "M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z", sort: "M6 4v12 M3.2 13.2L6 16l2.8-2.8 M14 16V4 M11.2 6.8L14 4l2.8 2.8", plus: "M10 4v12 M4 10h12",
  widgetAdd: `M10 16H2.5V4h15v6 M2.5 7.5h15 ${PLUS}`, checklist: "M3 5.2l1.4 1.4L7 4 M3 13.2l1.4 1.4L7 12 M10 5.5h7 M10 13.5h7", down: "M5 7.5l5 5 5-5", toPage: "M3 3.5h14v13H3z M10 6.5v7 M7 10.5l3 3 3-3", toTop: "M3 3.5h14v13H3z M10 13.5v-7 M7 9.5l3-3 3 3"
};
export function icon(name) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  for (const [k, v] of Object.entries({ viewBox: "0 0 20 20", class: "icon", "aria-hidden": "true", "data-name": name })) s.setAttribute(k, v);
  p.setAttribute("d", ICONS[name]); s.append(p);
  return s;
}
/** A button that shows only a picture. Its name appears when you point at it, and is what a screen reader says. */
export function iconButton(name, label, onclick, props = {}) { return el("button", { type: "button", tip: label, "aria-label": label, onclick, ...props, class: `ib ${props.class || ""}` }, icon(name)); }
export function setIcon(button, name, label) { if (button.firstChild?.dataset.name !== name) button.replaceChildren(icon(name)); button.dataset.tip = label; button.setAttribute("aria-label", label); }

/** The star of something you can make a favorite. on: whether it is one now. */
export function starButton(name, on, onclick, props = {}) { const b = iconButton("star", "", onclick, { ...props, class: `plain star ${props.class || ""}` }); setStar(b, name, on); return b; }
export function setStar(b, name, on) { b.setAttribute("aria-pressed", String(on)); b.dataset.tip = on ? "Take it off your favorites" : "Make it a favorite"; b.setAttribute("aria-label", `Favorite: ${name}`); }

/**
 * A small panel under a button. It closes when you click elsewhere or press Escape. Chrome does that for a "popover".
 * content: rows of [icon, words, what to do], or elements to show as they are.
 */
export function menu(anchor, content, { label = "" } = {}) {
  document.querySelector(".menu")?.remove();
  const m = el("div", { class: "menu", popover: "auto", role: Array.isArray(content[0]) ? "menu" : "dialog", "aria-label": label }, content.map((c) => (Array.isArray(c) ? el("button", { type: "button", role: "menuitem", onclick: () => { m.hidePopover(); c[2](); } }, icon(c[0]), c[1]) : c)));
  m.addEventListener("toggle", (e) => { if (e.newState === "closed") { m.remove(); if (document.activeElement === document.body && anchor.isConnected) anchor.focus({ preventScroll: true }); } });
  m.addEventListener("keydown", (e) => { const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], rows = [...m.querySelectorAll("[role=menuitem]")]; if (!step || !rows.length) return; e.preventDefault(); rows.at((rows.indexOf(document.activeElement) + step) % rows.length).focus(); });
  document.body.append(m); m.showPopover();
  const a = anchor.getBoundingClientRect();
  m.style.left = `${Math.max(6, Math.min(innerWidth - m.offsetWidth - 6, a.left))}px`; m.style.top = `${a.bottom + 5 + m.offsetHeight > innerHeight - 6 ? Math.max(6, a.top - m.offsetHeight - 5) : a.bottom + 5}px`;
  m.querySelector("button, input")?.focus({ preventScroll: true });
  return m;
}

/** What the keys are called on this computer. */
export const MAC = /mac/i.test(navigator.userAgentData?.platform || navigator.platform);
export const CMD = MAC ? "⌘" : "Ctrl";

export function toast(text) {
  const t = el("div", { class: "toast", role: "status", textContent: text });
  $("toasts").append(t);
  setTimeout(() => t.remove(), 4500);
}

/**
 * Opens a dialog holding `fields` and resolves with the pressed button's value, or null if it was closed.
 * buttons: [text, value, style]. The LAST one is what the Enter key does, so never put a delete there unless the dialog only asks about deleting.
 * closer: for a long dialog. A × with this name, and the title, stay in sight while you scroll.
 * nav: true gives it a row of buttons under the title, one for each <section> with an <h3>.
 */
export function dialog(title, fields, buttons, { wide = false, closer = "", nav = false, onOpen } = {}) {
  return new Promise((done) => {
    const d = el("dialog", { class: wide ? "wide" : "" });
    const finish = (value) => { d.close(); d.remove(); done(value); };
    const form = el("form", { onsubmit: (e) => { e.preventDefault(); finish(buttons[buttons.length - 1][1]); } },
      closer ? el("div", { class: "dialog-top" }, el("h2", { textContent: title }), iconButton("close", closer, () => finish(null), { class: "plain" }), nav && el("div", { class: "dialog-nav" }, fields.filter((f) => f.querySelector?.(":scope > h3")).map((f) => el("button", { type: "button", textContent: f.querySelector("h3").textContent, onclick: () => f.scrollIntoView({ block: "start" }) })))) : el("h2", { textContent: title }), ...fields,
      el("div", { class: "buttons" }, buttons.map(([text, value, style = ""], i) => {
        const main = i === buttons.length - 1 && value !== null;
        return el("button", { type: main ? "submit" : "button", textContent: text, class: style, onclick: main ? undefined : () => finish(value) });
      })));
    d.append(form);
    d.addEventListener("cancel", (e) => { e.preventDefault(); finish(null); });
    document.body.append(d);
    d.showModal();
    onOpen?.(d);
  });
}
export const confirm = async (title, text, yes) => (await dialog(title, [el("p", { textContent: text })], [["Cancel", null], [yes, "yes", "danger"]])) === "yes";
/** While dragging in a list: true if the pointer is past the middle of what it is over, so the drop goes after it. */
export const pastMiddle = (e, sideways = false) => { const r = e.currentTarget.getBoundingClientRect(); return sideways ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2; };
export const field = (label, control) => el("label", { class: "field" }, el("span", { textContent: label }), control);

export function ago(since) {
  const s = Math.max(0, Math.floor((Date.now() - since) / 1000)), m = Math.floor(s / 60);
  return s < 60 ? `${s} s` : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
