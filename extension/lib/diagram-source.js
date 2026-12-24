/**
 * lib/diagram-source.js: works out what was pasted, and mends the usual slips AI chats make in Mermaid.
 * Pure text in, text out. No page, no storage. Used by the viewer, the dashboard and the tests.
 *
 *   kind(text)        "mermaid" | "svg" | "text" (drawn with characters) | "markdown"
 *   hasDiagram(text)  true if any part of it is a diagram
 *   toMarkdown(text)  the same content with every diagram inside a labelled code fence
 *   mend(source)      { text, notes }: a corrected copy for drawing. The saved text is never changed.
 *   misread(source)   true if Mermaid would accept it but draw something else than was meant, so it must be mended first
 *
 * The dashboard runs this on everything in the library, so no text may freeze it or make it fail: anything longer than
 * LONGEST_TEXT is plain text, a line longer than LONGEST_LINE is never a diagram line, and lists are never spread into a call.
 */
(function (g) {
  "use strict";
  const LONGEST_TEXT = 400000, LONGEST_LINE = 5000; // characters. Mermaid itself stops at 200,000

  /* ---------- what is it? ---------- */
  // Words such as "graph" or "timeline" also start ordinary sentences, so those must stand alone or carry their usual second word.
  const HEADER = /^\s*(?:flowchart(?:-elk)?\b|graph\s+(?:TB|TD|LR|RL|BT)\b|sequenceDiagram\b|stateDiagram(?:-v2)?\b|erDiagram\b|classDiagram(?:-v2)?\b|gitGraph\b|C4(?:Context|Container|Component|Dynamic|Deployment)\b|requirementDiagram\b|quadrantChart\b|(?:architecture|xychart|sankey|block|packet|radar|treemap)(?:-beta)?\s*$|xychart(?:-beta)?\s+horizontal|pie(?:\s+(?:title|showData)\b.*|\s*)$|(?:gantt|mindmap|timeline|journey|kanban)\s*$)/i;
  const BOX = /[\u2500-\u257f]/;
  const PLUS = /\+[-=]{2,}/;
  const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/;
  const MERMAID_LINE = /-->|---|-\.->|==>|->>|-->>|--x|--o|:::|^\s*(?:end|subgraph|participant|actor|note|loop|alt|else|opt|par|and|class|classDef|style|linkStyle|direction|state|section|title|activate|deactivate|autonumber|%%)\b|^\s+\S|[\]})]\s*;?$/i; // test it on a line without spaces at its end

  const isMermaidLine = (l) => l.length <= LONGEST_LINE && MERMAID_LINE.test(l.trimEnd());
  const lines = (t) => String(t ?? "").replace(/\r\n?/g, "\n").split("\n");

  /** The first line that says something, after comments and a --- settings block. */
  function firstLine(ls) {
    let i = 0;
    while (i < ls.length && (!ls[i].trim() || /^\s*%%/.test(ls[i]))) i++;
    if (/^---\s*$/.test(ls[i] || "")) { let j = i + 1; while (j < ls.length && !/^---\s*$/.test(ls[j])) j++; if (j < ls.length) { i = j + 1; while (i < ls.length && (!ls[i].trim() || /^\s*%%/.test(ls[i]))) i++; } }
    return i;
  }
  /** Copying from a chat page often brings the word "mermaid" along as the first line. */
  const dropWord = (ls) => { const i = ls.findIndex((l) => l.trim()); return i >= 0 && /^\s*mermaid\s*(?:copy(?: code)?)?\s*$/i.test(ls[i]) ? ls.slice(i + 1) : ls; };
  const isHeader = (l) => l.length <= LONGEST_LINE && HEADER.test(l);
  const isMermaid = (t) => { const ls = dropWord(lines(t)); return isHeader(ls[firstLine(ls)] || ""); };
  const isDrawn = (ls) => ls.filter((l) => BOX.test(l)).length >= 2 || ls.filter((l) => PLUS.test(l)).length >= 2;

  /* A drawing made of characters also has lines with only words: its labels. They must stay in it, or everything shifts. */
  const LISTED = /^\s*(?:[-*]\s|\d{1,3}[.)]\s|#{1,6}\s|>\s)/; // a list, a heading or a quote
  const inkOnly = (l) => BOX.test(l) || PLUS.test(l) || /^[\s|v^<>▼▲►◄↓↑→←]+$/.test(l);
  const isSentence = (l) => /[.:!?]$/.test(l) && l.trim().split(/\s+/, 5).length > 3;
  /** Words with a place of their own: set in from the edge, or in columns. True for the drawing's own lines too. */
  function isPlaced(l) {
    if (l.length > LONGEST_LINE) return false;
    l = l.trimEnd();
    return inkOnly(l) || (!LISTED.test(l) && !isSentence(l) && (/^\s{2,}\S/.test(l) || /\S {3,}\S/.test(l)));
  }
  /** A line right above the drawing, with no empty line between. Its first spaces are often lost in copying, so a short one counts too. */
  const isLabel = (l) => l.length <= LONGEST_LINE && (isPlaced(l) || (!LISTED.test(l) && !FENCE.test(l) && !isSentence(l.trimEnd()) && l.trim().length <= 60));

  /** Where the drawing around line `at` starts and ends. It may hold empty lines, if what follows them is still set out like a drawing. */
  function drawingAt(ls, at, floor) {
    let from = at, to = at + 1;
    while (to < ls.length && ls[to].trim() && !FENCE.test(ls[to])) to++;
    while (from > floor && ls[from - 1].trim() && isLabel(ls[from - 1])) from--;
    for (;;) { // the next part, after an empty line
      let a = to; while (a < ls.length && !ls[a].trim()) a++;
      let b = a; while (b < ls.length && ls[b].trim() && isPlaced(ls[b]) && !FENCE.test(ls[b])) b++;
      if (b === a || (b < ls.length && ls[b].trim())) break;
      to = b;
    }
    for (;;) { // the part before, likewise
      let b = from; while (b > floor && !ls[b - 1].trim()) b--;
      let a = b; while (a > floor && ls[a - 1].trim() && isPlaced(ls[a - 1])) a--;
      if (a === b || b === from || (a > floor && ls[a - 1].trim())) break;
      from = a;
    }
    return [from, to];
  }

  /** Flowchart lines whose first line ("flowchart TD") was left behind when copying. */
  const isBareFlow = (ls) => { const full = ls.filter((l) => l.trim() && !/^\s*%%/.test(l)); return full.length > 0 && full.length < 500 && full.every((l) => l.length <= LONGEST_LINE && /^\s*[\w-]+(?:\[.*?\]|\(.*?\)|\{.*?\})?\s*(?:-->|-\.->|==>|--\s.+-->)\s*(?:\|[^|]*\|)?\s*[\w"]/.test(l)); };

  function kind(text) {
    const t = String(text ?? "");
    if (t.length > LONGEST_TEXT) return "markdown";
    const ls = lines(t);
    if (ls.some((l) => FENCE.test(l))) return "markdown";
    if (/^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(t)) return "svg";
    if (isMermaid(t) || isBareFlow(ls)) return "mermaid";
    // The whole text is one drawing if nothing is left outside it. Otherwise toMarkdown() finds the drawing inside it.
    if (!isDrawn(ls)) return "markdown";
    const full = ls.filter((l) => l.trim());
    if (inkOnly(full[0]) && inkOnly(full[full.length - 1])) return "text";
    const [from, to] = drawingAt(ls, ls.findIndex((l) => BOX.test(l) || PLUS.test(l)), 0);
    return ls.slice(0, from).concat(ls.slice(to)).some((l) => l.trim()) ? "markdown" : "text";
  }

  function fence(label, body) {
    let longest = 2;
    for (const m of body.matchAll(/`+/g)) if (m[0].length > longest) longest = m[0].length;
    const f = "`".repeat(longest + 1);
    return `${f}${label}\n${body.replace(/^\n+/, "").trimEnd()}\n${f}`;
  }

  function toMarkdown(text) {
    if (String(text ?? "").length > LONGEST_TEXT) return String(text);
    const k = kind(text), all = lines(text);
    if (k === "mermaid") return fence("mermaid", dropWord(all).join("\n"));
    if (k === "svg") return fence("svg", all.join("\n"));
    if (k === "text") return fence("text-diagram", all.join("\n"));
    const out = [];
    let floor = 0; // lines before this one are already part of something else
    for (let i = 0; i < all.length; i++) {
      const f = FENCE.exec(all[i]);
      if (f) { // already fenced: keep it, but name it if it is a diagram
        let j = i + 1;
        while (j < all.length && !new RegExp(`^\\s{0,3}${f[1][0]}{${f[1].length},}\\s*$`).test(all[j])) j++;
        const body = all.slice(i + 1, j), label = f[2].toLowerCase();
        if (["", "text", "txt", "plaintext", "ascii", "diagram", "mmd", "plain"].includes(label)) {
          const inner = body.join("\n");
          out.push(fence(isMermaid(inner) ? "mermaid" : isDrawn(body) ? "text-diagram" : label, inner));
        } else { for (let n = i; n <= j && n < all.length; n++) out.push(all[n]); if (j >= all.length) out.push(f[1]); }
        i = j; floor = j + 1; continue;
      }
      if (isHeader(all[i]) && (i === 0 || !all[i - 1].trim() || /^\s*mermaid\s*$/i.test(all[i - 1]))) { // Mermaid pasted without its fence
        let j = i + 1;
        while (j < all.length && (all[j].trim() ? !(j > i + 1 && !all[j - 1].trim() && !isMermaidLine(all[j])) : true) && !FENCE.test(all[j])) j++;
        if (j > i + 1) { if (/^\s*mermaid\s*$/i.test(out[out.length - 1] || "")) out.pop(); out.push("", fence("mermaid", all.slice(i, j).join("\n")), ""); i = j - 1; floor = j; continue; }
      }
      if (BOX.test(all[i]) || PLUS.test(all[i])) { // a drawing made of characters, without a fence
        const [s, j] = drawingAt(all, i, floor), block = all.slice(s, j);
        if (isDrawn(block)) { out.length -= i - s; out.push("", fence("text-diagram", block.join("\n")), ""); i = j - 1; floor = j; continue; } // the lines above it are in `out` already, one each
      }
      out.push(all[i]);
    }
    return out.join("\n");
  }

  const hasDiagram = (text) => /^\s{0,3}(?:`{3,}|~{3,})(?:mermaid|svg|text-diagram)\s*$/m.test(toMarkdown(text));

  function titleFor(text) {
    const t = String(text ?? "").slice(0, 20000); // a title is near the top
    const named = /^[ \t]*(?:title:?[ \t]+|#{1,3}[ \t]+)(\S.*)$/m.exec(t) || /^[ \t]*pie[ \t]+title[ \t]+(\S.*)$/m.exec(t);
    if (named) return named[1].replace(/[*_`#]/g, "").trim().slice(0, 80);
    const m = /^[ \t]*(flowchart|graph|sequenceDiagram|stateDiagram|erDiagram|classDiagram|gantt|pie|mindmap|timeline|journey|gitGraph|C4\w+|architecture)/im.exec(t);
    const names = { flowchart: "Flowchart", graph: "Flowchart", sequencediagram: "Sequence diagram", statediagram: "State diagram", erdiagram: "Data diagram", classdiagram: "Class diagram", gantt: "Gantt chart", pie: "Pie chart", mindmap: "Mind map", timeline: "Timeline", journey: "Journey", gitgraph: "Git graph", architecture: "Architecture diagram" };
    if (m) return names[m[1].toLowerCase()] || "Architecture diagram";
    if (kind(t) === "text") return (lines(t).map((l) => l.replace(/[^\p{L}\p{N} &'()/-]/gu, " ").trim().split(/ {3,}/)[0]).find((l) => /\p{L}{2}/u.test(l)) || "Diagram").slice(0, 60);
    if (kind(t) !== "markdown") return "Diagram";
    return (lines(t).find((l) => l.trim()) || "").replace(/[*_`#>-]/g, "").trim().slice(0, 60) || "Untitled";
  }

  /* ---------- mending Mermaid ---------- */
  const RISKY = /[()[\]{}"<>|;@&/\\#`]|--|:::/;
  const quoted = (s) => /^"[^"]*"$/.test(s.trim());
  const quote = (s) => `"${(quoted(s) ? s.trim().slice(1, -1) : s.trim()).replace(/"/g, "#quot;")}"`;

  // Longest opening first. Each shape's label sits between the two marks.
  const SHAPES = [["(((", [")))"]], ["([", ["])"]], ["[[", ["]]"]], ["[(", [")]"]], ["((", ["))"]], ["{{", ["}}"]], ["[/", ["/]", "\\]"]], ["[\\", ["\\]", "/]"]], ["[", ["]"]], ["(", [")"]], ["{", ["}"]], [">", ["]"]]];
  // What may follow a finished shape. This is how a bracket inside a label is told apart from the one that closes it.
  const AFTER = /^\s*(?:$|;|:::|@|&|~~~|<?(?:--|==|-\.)|[ox](?:--|==|-\.)|%%)/;

  function mendFlowLine(line, count) {
    let out = "", i = 0;
    while (i < line.length) {
      if (line[i] === '"') { const j = line.indexOf('"', i + 1); const e = j < 0 ? line.length : j + 1; out += line.slice(i, e); i = e; continue; }
      if (line[i] === "|") { // text on an arrow
        const j = line.indexOf("|", i + 1);
        if (j > 0) { const label = line.slice(i + 1, j); if (label.trim() && !quoted(label) && RISKY.test(label)) { out += `|${quote(label)}|`; count.labels++; } else out += line.slice(i, j + 1); i = j + 1; continue; }
      }
      const id = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_.]|-(?=[\p{L}\p{N}_]))*/u.exec(line.slice(i));
      if (!id) { out += line[i++]; continue; }
      let name = id[0]; i += name.length;
      const reserved = name === "end";
      if (reserved) { name = "end_"; count.words++; }
      let done = false;
      for (const [open, closers] of SHAPES) {
        if (!line.startsWith(open, i)) continue;
        let at = -1, close = "";
        for (let j = i + open.length; j < line.length && at < 0; j++) for (const c of closers) if (line.startsWith(c, j) && AFTER.test(line.slice(j + c.length))) { at = j; close = c; break; }
        if (at < 0) continue;
        const label = line.slice(i + open.length, at);
        if (open === ">" && !label.trim()) break;
        const fine = quoted(label) || !RISKY.test(label.replace(/<br\s*\/?>/gi, " "));
        out += name + open + (fine ? label : quote(label)) + close;
        if (!fine) count.labels++;
        i = at + close.length; done = true; break;
      }
      if (!done) out += reserved ? 'end_["end"]' : name;
    }
    return out;
  }

  function mendFlow(ls, count) {
    let n = 0;
    return ls.map((line) => {
      const t = line.trim();
      if (!t || /^(?:%%|flowchart\b|graph\b|classDef\b|class\b|style\b|linkStyle\b|click\b|direction\b|acc(?:Title|Descr)\b|---\s*$)/i.test(t) || /^end\s*;?$/i.test(t)) return line;
      const sub = /^(\s*subgraph\s+)(.+?)\s*$/i.exec(line);
      if (sub) {
        const named = /^([\w-]+)\s*\[(.*)\]$/.exec(sub[2]);
        if (named) { if (quoted(named[2]) || !RISKY.test(named[2])) return line; count.labels++; return `${sub[1]}${named[1]}[${quote(named[2])}]`; }
        if (quoted(sub[2]) || !RISKY.test(sub[2])) return line;
        count.labels++; return `${sub[1]}group_${++n}[${quote(sub[2])}]`;
      }
      // "A -- words --> B" becomes "A -->|words| B", so the words can be quoted like any other label.
      const bare = line.replace(/("[^"]*")|\s+%%.*$/g, (m, inQuotes) => inQuotes || ""); // no comments at the end of a line
      const moved = bare.replace(/(\s)(--|==|-\.)\s+([^|>"=-][^|>"]*?)\s+(-->|---|==>|===|\.->|-\.->)/g, (m, sp, a, words, b) => (RISKY.test(words) || /\bend\b/.test(words) ? `${sp}${b === ".->" ? "-.->" : b}|${words}|` : m));
      return spacedNames(mendFlowLine(moved, count), count);
    });
  }

  /** "User Interface --> Gateway": a name can't hold a space, so it becomes User_Interface with its words as the label. */
  function spacedNames(line, count) {
    const LINK = /("[^"]*"|\[[^\]]*\]|\([^)]*\)|\{[^}]*\})|(\s*(?:<?(?:--+[>ox]?|==+>?|-\.+->?)|~~~)(?:\|[^|]*\|)?\s*|\s+&\s+)/g;
    const parts = []; let from = 0, m;
    while ((m = LINK.exec(line))) if (m[2]) { parts.push(line.slice(from, m.index), m[2]); from = LINK.lastIndex; }
    parts.push(line.slice(from));
    if (parts.length < 3) return line;
    return parts.map((p, i) => {
      if (i % 2) return p;
      const n = /^(\s*)([\p{L}\p{N}_][\p{L}\p{N}_-]*(?:\s+[\p{L}\p{N}_][\p{L}\p{N}_-]*)+)(\s*;?\s*|\s*[[({].*)$/u.exec(p);
      if (!n) return p;
      count.names++;
      const id = n[2].trim().replace(/\s+/g, "_");
      return `${n[1]}${id}${/^\s*[[({]/.test(n[3]) ? n[3].trimStart() : `["${n[2].trim()}"]${n[3]}`}`;
    }).join("");
  }

  const ER_LINK = /^(\s*\S+\s+[|}o{]{1,2}(?:--|\.\.)[|}o{]{1,2}\s+\S+\s*:\s*)(.+?)\s*$/;
  function mendData(ls, count) {
    return ls.map((line) => {
      const rel = ER_LINK.exec(line);
      if (rel) { if (quoted(rel[2]) || /^[\w-]+$/.test(rel[2])) return line; count.labels++; return `${rel[1]}"${rel[2].replace(/"/g, "'")}"`; }
      return line.replace(/^(\s+[A-Za-z_]\w*)\(([\w\s,]+)\)(\s+\w)/, (m, type, size, rest) => { count.labels++; return `${type}_${size.replace(/\W+/g, "_")}${rest}`; }); // varchar(255)
    });
  }

  // "Clients (10)" in a mind map would show only "10": the words before the bracket are taken for a hidden name.
  const MIND = /^(\s+)([^\s()[\]{}"][^()[\]{}"]*?)\s+([([{].*)$/;
  function mendMind(ls, count) { let n = 0; return ls.map((line) => { const m = MIND.exec(line); if (!m) return line; count.labels++; return `${m[1]}item_${++n}["${`${m[2]} ${m[3]}`.trim().replace(/"/g, "'")}"]`; }); }

  const STATE_MOVE = /^(\s*)([^%].*?)\s*-->\s*([^:]+?)(\s*:.*)?$/;
  function misread(source) {
    const ls = dropWord(lines(source)), h = (ls[firstLine(ls)] || "").trim();
    if (/^stateDiagram/i.test(h)) return ls.some((l) => { const m = STATE_MOVE.exec(l); return m && [m[2], m[3]].some((s) => /\s/.test(s.trim()) && !/^\[\*\]$|<<|^".*"$/.test(s.trim())); });
    if (/^mindmap/i.test(h)) return ls.slice(firstLine(ls) + 1).some((l) => MIND.test(l));
    return false;
  }

  function mendState(ls, count) {
    const alias = new Map();
    const id = (name) => {
      const t = name.trim();
      if (/^(?:\[\*\]|[\w-]+)(?::::\w+)?$/.test(t)) return t;
      if (!alias.has(t)) { alias.set(t, `state_${alias.size + 1}`); count.labels++; }
      return alias.get(t);
    };
    const body = ls.map((line) => {
      const m = /^(\s*)(.+?)\s*-->\s*([^:]+?)(\s*:.*)?$/.exec(line);
      return m && !/^\s*%%/.test(line) ? `${m[1]}${id(m[2])} --> ${id(m[3])}${m[4] || ""}` : line;
    });
    const at = body.findIndex((l) => /^\s*stateDiagram/i.test(l));
    body.splice(at + 1, 0, ...[...alias].map(([t, i]) => `  state ${quote(t)} as ${i}`));
    return body;
  }

  function mendSequence(ls, count) {
    return ls.map((line) => {
      const m = /^(\s*(?:[^:]*-(?:>>|>|x|\))[^:]*|note\s+(?:over|left of|right of)\s+[^:]+))(:)(.*)$/i.exec(line);
      if (!m || !/;/.test(m[3])) return line;
      const fixed = m[3].replace(/#(?!(?:\d{2,6}|[a-z]{2,});)/g, "#35;").replace(/(#(?:\d{2,6}|[a-z]{2,});)|;(\s*$)?/g, (x, entity, end) => (entity ? entity : end !== undefined ? "" : "#59;"));
      if (fixed !== m[3]) count.labels++;
      return m[1] + m[2] + fixed;
    });
  }

  function mend(source) {
    const count = { characters: 0, arrows: 0, labels: 0, words: 0, names: 0 }, notes = [];
    let t = String(source ?? "").replace(/\r\n?/g, "\n");
    const swap = (re, to, what) => { t = t.replace(re, (...a) => { count[what]++; return typeof to === "function" ? to(...a) : to; }); };
    swap(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g, "", "characters");
    swap(/[\u00a0\u2002-\u200a\u202f\u3000]/g, " ", "characters");
    swap(/&(gt|lt|amp|quot|#39|nbsp);/g, (m, n) => ({ gt: ">", lt: "<", amp: "&", quot: '"', "#39": "'", nbsp: " " })[n], "characters");
    swap(/[\u201c\u201d\u201e\u2033]/g, '"', "characters");
    swap(/[\u2018\u2019]/g, "'", "characters");
    swap(/(^|[\s\])}\w"])(?:-?[\u2013\u2014]{1,2}|[\u2013\u2014]-)>/gm, (m, before) => `${before}-->`, "arrows");
    let ls = dropWord(t.split("\n"));
    const head = (ls[firstLine(ls)] || "").trim();
    if (!HEADER.test(head) && ls.some((l) => /[\])}\w"]\s*(?:-->|---|-\.->|==>)\s*(?:\|[^|]*\|\s*)?[\w"]/.test(l))) { ls.unshift("flowchart TD"); notes.push("the missing first line was added"); }
    const h = (ls[firstLine(ls)] || "").trim();
    if (/^(?:flowchart|graph)\b/i.test(h)) ls = mendFlow(ls, count);
    else if (/^stateDiagram/i.test(h)) ls = mendState(ls, count);
    else if (/^sequenceDiagram/i.test(h)) ls = mendSequence(ls, count);
    else if (/^erDiagram/i.test(h)) ls = mendData(ls, count);
    else if (/^mindmap/i.test(h)) ls = mendMind(ls, count);
    const say = (n, one, many) => { if (n) notes.push(n === 1 ? `1 ${one}` : `${n} ${many}`); };
    say(count.labels, "label was put in quotes", "labels were put in quotes");
    say(count.names, "name with a space was joined up", "names with spaces were joined up");
    say(count.arrows, "arrow was corrected", "arrows were corrected");
    say(count.words, "use of the reserved word \"end\" was renamed", "uses of the reserved word \"end\" were renamed");
    say(count.characters, "special character was replaced", "special characters were replaced");
    return { text: ls.join("\n"), notes };
  }

  /** True if the text is one diagram and nothing else. An answer that also has words around the diagram is a note. */
  function isWhole(text) {
    const k = kind(text);
    if (k !== "markdown") return true;
    const t = String(text ?? "").trim();
    if (t.length > LONGEST_TEXT) return false;
    const ls = lines(t), mark = /^(?:`{3,}|~{3,})/.exec(ls[0])?.[0];
    return Boolean(mark) && ls.length > 2 && ls.findIndex((l, i) => i > 0 && l.trim() === mark) === ls.length - 1 && hasDiagram(t);
  }

  /** The paper a diagram was made for, "light" or "dark", when it sets its own theme or colors at the top. Otherwise "". */
  function ownColors(source) {
    const t = String(source ?? "").replace(/\r\n?/g, "\n");
    const settings = [/^\s*---\n([\s\S]*?)\n---/.exec(t)?.[1] || "", ...(t.match(/%%\{[\s\S]*?\}%%/g) || [])].join("\n");
    if (!/\btheme(?:Variables)?["'\u2018-\u201d]?\s*:/i.test(settings)) return "";
    return /\btheme["'\u2018-\u201d]?\s*:\s*["'\u2018-\u201d]?dark\b/i.test(settings) ? "dark" : "light";
  }

  g.DiagramSource = Object.freeze({ kind, hasDiagram, toMarkdown, titleFor, mend, misread, ownColors, isWhole });
})(globalThis);
