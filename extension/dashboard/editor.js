/**
 * dashboard/editor.js: the box you write notes, prompts and sticky notes in. Markdown takes shape while you type: "## " makes a
 * heading, "- [ ] " a box you can tick. What is saved stays plain text, with every sign in it.
 *
 * How it works: `text` is the truth, and the page shows it as one <div> per line. Chrome's own editing is stopped before it happens
 * (beforeinput), the change is made in `text`, and only the lines that differ are drawn again. So nothing pasted can bring formatting
 * or code along: it is read as text and placed as text. Input methods (accents, Thai, Chinese) can't be stopped, so there Chrome
 * writes in the page first, and sync() reads the result back.
 * A text of more than LONGEST characters gets Chrome's plain text box instead, which stays quick.
 */
import { el, MAC } from "./ui.js";
const { DiagramSource } = globalThis;
const LONGEST = 60000, LONGEST_LINE = 2000; // characters. A longer line is shown without markup
const UNDO_STEPS = 200, UNDO_SIZE = 4_000_000, PAUSE = 800; // ms without typing that starts a new step to undo

const TASK = /^(\s*)(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\][ \t]/, LIST = /^(\s*)([-*+]|\d{1,9}[.)])[ \t]+/, FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const plainText = (t) => String(t ?? "").replace(/\r\n?/g, "\n");
const same = (a, b) => a.length === b.length && a === b;

/* ---------- how a line looks ---------- */
/** One class name per line. Inside a code fence nothing is markup. A text that is one bare diagram has none at all. */
function looks(lines, markup) {
  let fence = "";
  return lines.map((l) => {
    if (!markup) return "";
    const f = FENCE.exec(l);
    if (fence) { if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !l.trim().slice(f[1].length).trim()) fence = ""; return "code"; }
    if (f) { fence = f[1]; return "code"; }
    if (l.length > LONGEST_LINE) return "";
    const h = /^(#{1,6})\s/.exec(l); if (h) return `h${Math.min(4, h[1].length)}`;
    const t = TASK.exec(l); if (t) return t[2] === " " ? "task" : "task done";
    if (/^\s{0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/.test(l)) return "rule";
    return LIST.test(l) ? "item" : /^\s{0,3}>/.test(l) ? "quote" : "";
  });
}
const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*\s][^*]*\*)|(\[[^\][]+\]\([^()\s]+\))/g;
function inline(text) {
  if (text.length > LONGEST_LINE) return [text];
  const out = []; let at = 0, m; INLINE.lastIndex = 0;
  const sign = (t) => el("span", { class: "sign", textContent: t });
  while ((m = INLINE.exec(text))) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const [all, code, bold, gone, slant] = m;
    if (code) out.push(el("span", { class: "mono", textContent: all }));
    else if (bold || gone) out.push(el(bold ? "strong" : "s", {}, sign(all.slice(0, 2)), all.slice(2, -2), sign(all.slice(-2))));
    else if (slant) out.push(el("em", {}, sign("*"), all.slice(1, -1), sign("*")));
    else out.push(el("span", { class: "address-in-text", textContent: all }));
    at = INLINE.lastIndex;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
function drawLine(text, look) {
  const line = el("div", { class: look });
  if (!text) { line.append(document.createElement("br")); return line; }
  if (look.startsWith("task")) {
    const [all, indent] = TASK.exec(text);
    // The six signs stay in the text, unseen, with a box drawn over them.
    line.append(indent, el("span", { class: "tick", textContent: all.slice(indent.length) }), ...inline(text.slice(all.length)));
  } else if (/^h\d$/.test(look)) { const n = /^#+\s/.exec(text)[0].length; line.append(el("span", { class: "sign", textContent: text.slice(0, n) }), ...inline(text.slice(n))); }
  else if (look === "item") { const n = LIST.exec(text)[0].length; line.append(el("span", { class: "sign", textContent: text.slice(0, n) }), ...inline(text.slice(n))); }
  else if (look === "quote") { const n = /^\s*>\s?/.exec(text)[0].length; line.append(el("span", { class: "sign", textContent: text.slice(0, n) }), ...inline(text.slice(n))); }
  else if (look === "code") line.append(text);
  else line.append(...inline(text));
  return line;
}

/**
 * value, label, placeholder, class: as for a text box. oninput(value) is called after every change you make, not after set().
 * Gives back { root, value, set(text), focus(), focused(), checklist() }.
 */
export function editor({ value = "", label, placeholder = "", className = "", oninput }) {
  const root = el("div", { class: "text-box" });
  let text = plainText(value), lines = [], look = [], box = null, big = null;
  let anchor = text.length, head = text.length; // where the selection starts and where its moving end is, as places in `text`
  let past = [], future = [], lastKind = "", lastTime = 0, writing = false; // writing: an input method is busy

  /* ---------- places: between a number in `text` and a spot on the page ---------- */
  const lineAt = (at) => { let i = 0, start = 0; while (i < lines.length - 1 && start + lines[i].length < at) { start += lines[i].length + 1; i++; } return { i, start, col: at - start, line: lines[i] }; };
  function placeOf(node, off) {
    if (node === box) { let n = 0; for (let i = 0; i < off && i < lines.length; i++) n += lines[i].length + 1; return Math.min(text.length, n); }
    let line = node; while (line && line.parentNode !== box) line = line.parentNode;
    if (!line) return 0;
    let start = 0; for (let i = 0, k = [...box.childNodes].indexOf(line); i < k; i++) start += (lines[i]?.length ?? 0) + 1;
    const r = document.createRange(); r.setStart(line, 0); r.setEnd(node, off);
    return Math.min(text.length, start + r.toString().length);
  }
  function spotOf(at) {
    const { i, col } = lineAt(at), line = box.childNodes[i], walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let left = col, node, last = null;
    while ((node = walk.nextNode())) { if (left < node.length) return [node, left]; left -= node.length; last = node; }
    return last ? [last, last.length] : [line, 0];
  }
  function readSelection() { const s = getSelection(); if (s.anchorNode && box.contains(s.anchorNode) && box.contains(s.focusNode)) { anchor = placeOf(s.anchorNode, s.anchorOffset); head = placeOf(s.focusNode, s.focusOffset); } }
  const ends = () => [Math.min(anchor, head), Math.max(anchor, head)];
  function showSelection() {
    if (!focused()) return;
    getSelection().setBaseAndExtent(...spotOf(anchor), ...spotOf(head));
    const spot = spotOf(head), r = document.createRange(); r.setStart(...spot); r.collapse(true);
    const line = box.childNodes[lineAt(head).i], where = r.getClientRects()[0] || line.getBoundingClientRect(), b = box.getBoundingClientRect(); // an empty line has no rectangle for the cursor
    if (where.bottom > b.top + box.clientHeight - 8) box.scrollTop += where.bottom - b.top - box.clientHeight + 14; else if (where.top < b.top + 4) box.scrollTop -= b.top - where.top + 8;
  }

  /* ---------- drawing ---------- */
  let markup = true;
  function draw(all = false) {
    markup = DiagramSource.kind(text) === "markdown";
    const next = text.split("\n"), nextLook = looks(next, markup), alike = (i, j) => same(lines[i], next[j]) && look[i] === nextLook[j];
    let top = 0, end = 0;
    if (!all) { const most = Math.min(lines.length, next.length); while (top < most && alike(top, top)) top++; while (end < most - top && alike(lines.length - 1 - end, next.length - 1 - end)) end++; }
    const fresh = []; for (let i = top; i < next.length - end; i++) fresh.push(drawLine(next[i], nextLook[i]));
    if (all) box.replaceChildren(...fresh);
    else { const after = box.childNodes[lines.length - end] || null; for (let i = lines.length - end - 1; i >= top; i--) box.childNodes[i].remove(); const f = document.createDocumentFragment(); f.append(...fresh); box.insertBefore(f, after); }
    lines = next; look = nextLook;
    box.toggleAttribute("data-empty", !text);
  }

  /* ---------- changing ---------- */
  function remember(kind) {
    const now = performance.now(), goesOn = kind === "type" && lastKind === "type" && now - lastTime < PAUSE;
    if (!goesOn) { past.push({ text, anchor, head }); let size = 0; for (let i = past.length - 1; i >= 0; i--) if ((size += past[i].text.length) > UNDO_SIZE || past.length - i > UNDO_STEPS) { past = past.slice(i + 1); break; } }
    lastKind = kind; lastTime = now; future = [];
  }
  function change(next, from, to = from, kind = "") {
    remember(kind); text = next; anchor = from; head = to;
    if (text.length > LONGEST) return swap(true);
    draw(); showSelection(); oninput?.(text);
  }
  const replace = (from, to, words, kind) => change(text.slice(0, from) + words + text.slice(to), from + words.length, undefined, kind);
  function step(from, to) {
    const was = from.pop(); if (!was) return;
    to.push({ text, anchor, head }); ({ text, anchor, head } = was); lastKind = "";
    draw(); showSelection(); oninput?.(text);
  }

  const inCode = (i) => look[i] === "code";
  const mark = (at) => { const l = lineAt(at), m = look[l.i]?.startsWith("task") && TASK.exec(l.line); return m ? { ...l, from: l.start + m[1].length, to: l.start + m[0].length, tickAt: l.start + m[0].length - 3 } : null; };
  /** The tick box counts as one thing: what you type in front of it, or in it, goes behind it. */
  const behindBox = (at) => { const m = mark(at); return m && at >= m.from && at < m.to ? m.to : at; };
  const tick = (m) => { const s = [anchor, head]; change(text.slice(0, m.tickAt) + (text[m.tickAt] === " " ? "x" : " ") + text.slice(m.tickAt + 1), ...s); };

  /** Enter goes on with a list, a quote or a row of boxes. Enter on an empty one ends it. */
  function newLine(from, to) {
    const { i, start, col, line } = lineAt(from), m = markup && !inCode(i) && (TASK.exec(line) || LIST.exec(line) || /^\s{0,3}>\s?/.exec(line));
    if (!m || col < m[0].length) return replace(from, to, "\n");
    if (from === to && !line.slice(m[0].length).trim()) return change(text.slice(0, start) + text.slice(start + line.length), start);
    const next = m[0].replace(/\[[xX]\]/, "[ ]").replace(/^(\s*)(\d{1,9})/, (all, space, n) => space + (Number(n) + 1));
    replace(from, to, `\n${next}`);
  }
  /** Where a key that deletes would reach, if Chrome doesn't say. */
  function reach(type, at) {
    const back = /Backward$/.test(type), { start, line, col } = lineAt(at);
    if (/Line/.test(type)) return back ? [col ? start : Math.max(0, at - 1), at] : [at, col < line.length ? start + line.length : Math.min(text.length, at + 1)];
    if (back) { const parts = [...new Intl.Segmenter().segment(text.slice(Math.max(0, at - 40), at))]; return [at - (parts.at(-1)?.segment.length || 0), at]; }
    return [at, at + ([...new Intl.Segmenter().segment(text.slice(at, at + 40))][0]?.segment.length || 0)];
  }

  /** Something wrote in the page itself: an input method, or a tool that Chrome doesn't let a page stop. */
  function sync() {
    const read = (n) => { if (n.nodeType === 3) return n.data; if (n.nodeName === "BR") return n.nextSibling ? "\n" : ""; return [...n.childNodes].map(read).join(""); };
    const s = getSelection(), before = [], kids = [...box.childNodes];
    let found = plainText(kids.map((n) => read(n)).join("\n"));
    if (!text.includes("\u00a0")) found = found.replaceAll("\u00a0", " "); // Chrome puts these in where two spaces meet
    let at = head;
    if (s.focusNode && box.contains(s.focusNode)) { // counted on the page as it is now, not on the lines as they were
      let line = s.focusNode; while (line !== box && line.parentNode !== box) line = line.parentNode;
      if (line === box) at = found.length; else { for (const n of kids) { if (n === line) break; before.push(read(n)); } const r = document.createRange(); r.setStart(line, 0); r.setEnd(s.focusNode, s.focusOffset); at = before.join("\n").length + (before.length ? 1 : 0) + r.toString().length; }
    }
    remember("type"); text = found; anchor = head = Math.min(at, text.length);
    draw(true); showSelection(); oninput?.(text);
  }

  function build() {
    box = el("div", { class: `note-text live ${className}`, contentEditable: "true", spellcheck: true, role: "textbox", "aria-multiline": "true", "aria-label": label, "data-placeholder": placeholder });
    Object.defineProperty(box, "value", { get: () => text, set: (v) => api.set(v), configurable: true }); // like a text box
    box.addEventListener("beforeinput", (e) => {
      const type = e.inputType;
      if (type === "historyUndo" || type === "historyRedo") { e.preventDefault(); return type === "historyUndo" ? step(past, future) : step(future, past); }
      if (!e.cancelable || e.isComposing) return; // sync() follows
      e.preventDefault();
      if (type.startsWith("format")) return; // Command-B and the like: there is only plain text here
      readSelection();
      const r = e.getTargetRanges()[0]; let [from, to] = r ? [placeOf(r.startContainer, r.startOffset), placeOf(r.endContainer, r.endOffset)] : ends();
      if (from > to) [from, to] = [to, from];
      const [a, b] = ends(), alone = a === b;
      if (type.startsWith("delete")) {
        if (from === to) [from, to] = alone ? reach(type, a) : [a, b];
        if (alone && type === "deleteWordBackward" && text[a - 1] === "\n") [from, to] = [a - 1, a]; // like a text box: only the line break, not also the word before it
        const m = alone && mark(a);
        if (m && type === "deleteContentBackward" && a > m.from && a <= m.to) return change(text.slice(0, m.from) + text.slice(m.to), m.from); // Backspace right behind a box takes the box
        if (from !== to) change(text.slice(0, from) + text.slice(to), from, undefined, type === "deleteContentBackward" && to - from < 3 ? "type" : "");
        return;
      }
      if (type === "insertParagraph") return newLine(from, to);
      if (type === "insertLineBreak") return replace(from, to, "\n");
      const words = plainText(e.data ?? e.dataTransfer?.getData("text/plain")); if (!words) return;
      if (from === to) from = to = behindBox(from);
      if (words === " " && from === to && markup) { // "[] " is a quick way to start a list of boxes
        const l = lineAt(from), m = !inCode(l.i) && /^(\s*)(?:[-*+][ \t])?\[\]$/.exec(l.line.slice(0, l.col));
        if (m) return replace(l.start, from, `${m[1]}- [ ] `);
      }
      replace(from, to, words, words.length === 1 ? "type" : "");
    });
    box.addEventListener("compositionstart", () => { writing = true; });
    box.addEventListener("compositionend", () => { writing = false; sync(); });
    box.addEventListener("input", () => { if (!writing) sync(); }); // only reached when beforeinput couldn't stop it
    const take = (e) => { readSelection(); const [a, b] = ends(); if (a === b) return false; e.preventDefault(); e.clipboardData.setData("text/plain", text.slice(a, b)); return [a, b]; };
    box.addEventListener("copy", take);
    box.addEventListener("cut", (e) => { const cut = take(e); if (cut) replace(...cut, ""); });
    box.addEventListener("paste", (e) => { e.preventDefault(); const words = plainText(e.clipboardData.getData("text/plain")); if (!words) return; readSelection(); let [a, b] = ends(); if (a === b) a = b = behindBox(a); replace(a, b, words); });
    box.addEventListener("dragstart", (e) => e.preventDefault());
    box.addEventListener("blur", readSelection); // so the cursor is in the same place when you come back
    box.addEventListener("pointerdown", (e) => {
      const t = !e.button && e.target.closest?.(".tick"); if (!t) return;
      e.preventDefault(); // the cursor stays where it was
      tick(mark(placeOf(t, 0)));
    });
    box.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      const cmd = MAC ? e.metaKey : e.ctrlKey, key = e.key.toLowerCase();
      if (cmd && !e.altKey && (key === "z" || (key === "y" && !MAC))) { e.preventDefault(); return key === "y" || e.shiftKey ? step(future, past) : step(past, future); }
      if (cmd && key === "enter") { readSelection(); const m = mark(head); if (m) { e.preventDefault(); tick(m); } return; }
      if ((key === "arrowleft" || key === "arrowright") && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) { // step over a box in one go
        readSelection(); if (anchor !== head) return;
        const m = mark(key === "arrowleft" ? head : Math.min(text.length, head + (text[head] === "\n" ? 1 : 0)));
        if (key === "arrowleft" ? m && head > m.from && head <= m.to && m.from > 0 : m && head < m.to) { e.preventDefault(); anchor = head = key === "arrowleft" ? Math.max(0, m.start - 1) : m.to; showSelection(); }
      }
    });
    root.replaceChildren(box);
    lines = []; look = []; draw(true);
  }

  /** Between the live box and Chrome's own, when the text passes LONGEST. */
  function swap(tell) {
    const had = focused();
    big = null;
    if (text.length > LONGEST) {
      box = big = el("textarea", { class: `note-text ${className}`, value: text, spellcheck: false, "aria-label": label, placeholder, oninput: () => { text = big.value; oninput?.(text); } });
      root.replaceChildren(big); past = []; future = [];
    } else build();
    if (had) { box.focus(); if (big) big.setSelectionRange(head, head); else showSelection(); }
    if (tell) oninput?.(text);
  }
  const focused = () => Boolean(box) && document.activeElement === box;

  /** Turns the line with the cursor, or every selected line, into boxes to tick. If they all are, back into plain lines. */
  function checklist() {
    if (big) return;
    if (focused()) readSelection();
    const [a, b] = ends(), first = lineAt(a).i, last = lineAt(b).i, part = lines.slice(first, last + 1), all = part.every((l) => TASK.test(l) || (!l.trim() && part.length > 1)), start = lineAt(a).start;
    const next = part.map((l) => { if (all) return l.replace(TASK, "$1"); if (TASK.test(l) || (!l.trim() && part.length > 1)) return l; const m = LIST.exec(l); return m ? `${m[0]}[ ] ${l.slice(m[0].length)}` : l.replace(/^\s*/, (s) => `${s}- [ ] `); });
    const end = start + part.join("\n").length, words = next.join("\n");
    change(text.slice(0, start) + words + text.slice(end), first === last ? Math.max(start, a + words.length - (end - start)) : start, first === last ? undefined : start + words.length);
    api.focus();
  }

  const api = {
    root, get value() { return text; }, focused, checklist,
    /** From outside: another window, or a restore. Your place in the text is kept as far as it still exists. */
    set(next) {
      next = plainText(next); if (same(next, text)) return;
      text = next; anchor = Math.min(anchor, text.length); head = Math.min(head, text.length); past = []; future = [];
      if (big ? text.length <= LONGEST : text.length > LONGEST) swap(); else if (big) big.value = text; else { draw(); showSelection(); }
    },
    focus() { box.focus({ preventScroll: true }); if (!big) showSelection(); }
  };
  if (text.length > LONGEST) swap(); else build();
  return api;
}
