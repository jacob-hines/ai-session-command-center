/**
 * viewer/viewer.js: draws notes and diagrams inside a locked box.
 *
 * WHY A BOX: a pasted diagram is text from somewhere else, and the drawing library is large. Chrome runs this page as a
 * "sandbox" page (see manifest.json): it has no extension powers, no storage and no way to open tabs. Its policy blocks
 * connections, and lock.js switches off WebRTC, which the policy doesn't cover. SECURITY.md says what is left.
 *
 * In:   { type: "show", id, text, theme, colors, ticks }        from the dashboard only
 * Out:  { type: "ready" } | { type: "shown", id } | { type: "link", url } | { type: "pressed" } | { type: "escape" }
 *       { type: "tick", nth, count }   a box was ticked: only its number. The dashboard makes the change
 */
(function () {
  "use strict";
  const out = document.getElementById("out");
  const tell = (msg) => parent.postMessage(msg, "*"); // a sandbox page has no address of its own, so the receiver can't be named
  let latest = 0;

  function el(tag, props = {}, ...kids) {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...kids.filter(Boolean));
    return n;
  }

  /* ---------- Mermaid, loaded only when a diagram needs it ---------- */
  let engine = null;
  let configKey = "";
  const mermaid = () => (engine ??= new Promise((ok, no) => {
    const s = el("script", { src: "vendor/mermaid.min.js" });
    s.onload = () => ok(globalThis.mermaid.default || globalThis.mermaid);
    s.onerror = () => no(new Error("The drawing library is missing from the extension's folder."));
    document.head.append(s);
  }));

  /**
   * Colors and font come from theme.css, so a new styleguide changes the diagrams too. "base" is the one Mermaid theme
   * that takes its colors from outside; the others keep their own box colors. A diagram that sets its own colors keeps them.
   */
  function mermaidConfig(figure, source) {
    const cs = getComputedStyle(figure), v = (k) => cs.getPropertyValue(k).trim();
    const node = v("--diagram-node"), border = v("--diagram-node-border"), sub = v("--diagram-sub"), ink = v("--diagram-ink"), edge = v("--diagram-edge"), paper = v("--diagram-bg");
    const series = [1, 2, 3, 4, 5, 6].map((n) => v(`--diagram-${n}`));
    const many = (name, count, from, value) => Object.fromEntries(Array.from({ length: count }, (_, i) => [name + (i + from), value ?? series[i % series.length]]));
    const dark = document.documentElement.dataset.theme === "dark" && !figure.classList.contains("paper-light");
    const always = { startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, maxTextSize: 200000, maxEdges: 2000, fontFamily: v("--font-body") };
    const cfg = globalThis.DiagramSource.ownColors(source) ? { ...always, theme: dark ? "dark" : "default" } : {
      ...always, theme: "base",
      themeVariables: {
        darkMode: dark,
        background: paper, primaryColor: node, primaryBorderColor: border, primaryTextColor: ink, secondaryColor: sub, tertiaryColor: node,
        lineColor: edge, textColor: ink, titleColor: ink, nodeTextColor: ink,
        mainBkg: node, nodeBkg: node, nodeBorder: border, clusterBkg: sub, clusterBorder: border, actorBkg: node, actorBorder: border, signalColor: ink, signalTextColor: ink, sequenceNumberColor: paper, edgeLabelBackground: paper,
        rowOdd: sub, rowEven: node, noteBkgColor: series[0], noteBorderColor: border, noteTextColor: ink,
        ...many("pie", 12, 1), pieStrokeColor: paper, pieOuterStrokeColor: paper, pieOpacity: "1", pieSectionTextColor: ink, pieTitleTextColor: ink, pieLegendTextColor: ink,
        ...many("cScale", 12, 0), ...many("cScalePeer", 12, 0), ...many("cScaleInv", 12, 0, border), ...many("cScaleLabel", 12, 0, ink), scaleLabelColor: ink,
        ...many("git", 8, 0), ...many("gitInv", 8, 0, ink), ...many("gitBranchLabel", 8, 0, ink), commitLabelColor: ink, commitLabelBackground: sub,
        sectionBkgColor: sub, sectionBkgColor2: sub, altSectionBkgColor: paper, gridColor: border, taskBkgColor: series[1], taskBorderColor: border, activeTaskBkgColor: series[2], activeTaskBorderColor: border,
        doneTaskBkgColor: series[5], doneTaskBorderColor: border, critBkgColor: series[3], critBorderColor: border, taskTextColor: ink, taskTextDarkColor: ink, taskTextLightColor: ink, taskTextOutsideColor: ink,
        xyChart: { backgroundColor: paper, titleColor: ink, xAxisLabelColor: ink, xAxisTitleColor: ink, xAxisTickColor: border, xAxisLineColor: border, yAxisLabelColor: ink, yAxisTitleColor: ink, yAxisTickColor: border, yAxisLineColor: border, plotColorPalette: [series[0], ink, ...series.slice(1)].join(",") }
      }
    };
    return { key: JSON.stringify(cfg), cfg };
  }

  let count = 0;
  async function tryDraw(source, figure) {
    const m = await mermaid(), id = `drawing-${++count}`;
    const { key, cfg } = mermaidConfig(figure, source);
    if (key !== configKey) { m.initialize(cfg); configKey = key; }
    try { return (await m.render(id, source)).svg; } finally { document.getElementById(`d${id}`)?.remove(); }
  }

  /** Draws as written. If that fails, or would come out wrong, draws a corrected copy and says what was corrected. */
  async function drawMermaid(source, figure) {
    const { mend, misread } = globalThis.DiagramSource;
    try {
      if (misread(source)) throw new Error("Some names in this diagram hold spaces or brackets that Mermaid reads differently.");
      return { svg: await tryDraw(source, figure), notes: [] };
    } catch (first) {
      const fixed = mend(source);
      if (fixed.text.trim() !== source.trim()) try { return { svg: await tryDraw(fixed.text, figure), notes: fixed.notes }; } catch { /* report the first problem */ }
      throw first;
    }
  }

  /* ---------- links ---------- */
  /**
   * Chrome can open a real link in ways a page can't always stop: the mouse wheel, the right-click menu, dragging it to
   * the tab bar. So no real link is left here. Its address is put aside, and the dashboard shows it and asks first.
   */
  const XLINK = "http://www.w3.org/1999/xlink";
  function holdLinks(root) {
    for (const a of root.querySelectorAll("a, area")) {
      const url = a.getAttribute("href") ?? a.getAttributeNS(XLINK, "href");
      for (const name of ["href", "target", "ping", "download"]) a.removeAttribute(name);
      a.removeAttributeNS(XLINK, "href");
      if (url) { a.dataset.url = url; a.setAttribute("role", "link"); a.setAttribute("tabindex", "0"); }
    }
  }
  function askToOpen(e) {
    const a = e.target.closest?.("[data-url]");
    if (a) { e.preventDefault(); tell({ type: "link", url: a.dataset.url }); }
  }
  addEventListener("click", askToOpen, true);
  addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.repeat) askToOpen(e); });

  /* ---------- zoom and pan ---------- */
  const TOOLS = 44; // the strip at the bottom kept free for the zoom buttons
  function zoomable(figure, node, w, h, onPaperToggle) {
    const stage = el("div", { className: "stage" }, node), port = el("div", { className: "port", tabIndex: 0 }, stage);
    port.setAttribute("aria-label", "Diagram. Drag to move it, plus and minus to zoom, 0 to fit.");
    let scale = 1, x = 0, y = 0, touched = false; // touched: you zoomed or moved it, so it isn't simply fitted any more
    let W = 0, H = 0, fits = 1; // the room there is, and the scale at which the diagram fits into it
    stage.style.width = `${w}px`; stage.style.height = `${h}px`;
    /** At most half of the window may be empty on any side, so the diagram can't get lost. */
    const within = (at, size, view, room) => Math.max(Math.min(view / 2 - size, (room - size) / 2), Math.min(view / 2, at));
    const place = () => { x = within(x, w * scale, W, W); y = within(y, h * scale, H + TOOLS, H); stage.style.transform = `translate(${x}px, ${y}px) scale(${scale})`; level.textContent = `${Math.round(scale * 100)}%`; };
    const measure = () => {
      const alone = document.body.classList.contains("solo"), most = Math.max(560, innerHeight - 60);
      port.style.height = alone ? "" : `${Math.min(most, Math.max(60, Math.ceil(h * Math.min(2, port.clientWidth / w)))) + TOOLS}px`;
      W = port.clientWidth; H = Math.max(20, port.clientHeight - TOOLS);
      fits = Math.min(W / w, H / h, alone ? 8 : 2) || 1;
    };
    const fit = () => { touched = false; measure(); scale = fits; x = (W - w * scale) / 2; y = (H - h * scale) / 2; place(); };
    /** The window changed size. The diagram grows or shrinks with it, also after you zoomed or moved it: then the same part of it stays in the middle. */
    const resized = () => {
      if (!port.clientWidth) return;
      if (!touched) return fit();
      const midX = (W / 2 - x) / scale, midY = (H / 2 - y) / scale, zoomed = scale / fits;
      measure(); scale = Math.min(8, Math.max(0.05, fits * zoomed)); x = W / 2 - midX * scale; y = H / 2 - midY * scale; place();
    };
    const zoom = (by, cx = port.clientWidth / 2, cy = port.clientHeight / 2) => {
      const next = Math.min(8, Math.max(0.05, scale * by));
      x = cx - (cx - x) * (next / scale); y = cy - (cy - y) * (next / scale); scale = next; touched = true; place();
    };
    const button = (text, label, onclick) => { const b = el("button", { type: "button", textContent: text, title: label, onclick }); b.setAttribute("aria-label", label); return b; };
    const level = el("span", { className: "level" });
    const large = button("Fill", "Show only this diagram", () => solo(document.body.classList.contains("solo") && figure.classList.contains("chosen") ? null : figure));
    large.className = "large";
    const controls = [button("−", "Zoom out", () => zoom(1 / 1.25)), level, button("+", "Zoom in", () => zoom(1.25)), button("Fit", "Fit the diagram to the window", fit)];
    if (document.documentElement.dataset.theme === "dark" && onPaperToggle) {
      const isLight = figure.classList.contains("paper-light");
      controls.push(button(isLight ? "Dark" : "Light", "Switch diagram background between dark and light paper", onPaperToggle));
    }
    controls.push(large);
    figure.append(port, el("div", { className: "tools" }, ...controls));

    port.addEventListener("wheel", (e) => {
      const r = port.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY / 200), e.clientX - r.left, e.clientY - r.top); }
      else if (document.body.classList.contains("solo")) { e.preventDefault(); x -= e.deltaX; y -= e.deltaY; touched = true; place(); }
    }, { passive: false });
    port.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const fromX = e.clientX, fromY = e.clientY, sx = fromX - x, sy = fromY - y;
      let moving = false;
      const move = (ev) => {
        if (!(ev.buttons & 1)) return end(); // the button was let go outside this page
        if (!moving) { // only now: taking hold of the mouse at once would swallow a click on a link
          if (Math.hypot(ev.clientX - fromX, ev.clientY - fromY) < 4) return;
          moving = true; port.setPointerCapture(e.pointerId); port.classList.add("moving");
        }
        x = ev.clientX - sx; y = ev.clientY - sy; touched = true; place();
      };
      const end = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); port.classList.remove("moving"); };
      addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
    });
    port.addEventListener("dragstart", (e) => e.preventDefault()); // Chrome's own dragging of a picture would stop the move
    port.addEventListener("keydown", (e) => { const f = { "+": () => zoom(1.25), "=": () => zoom(1.25), "-": () => zoom(0.8), 0: fit }[e.key]; if (f) { e.preventDefault(); f(); } });
    new ResizeObserver(() => { if (port.clientWidth !== W || Math.max(20, port.clientHeight - TOOLS) !== H) resized(); }).observe(port);
    figure.resized = resized;
    figure.fit = fit;
    fit();
  }

  function solo(figure) {
    document.body.classList.toggle("solo", Boolean(figure));
    for (const f of document.querySelectorAll("figure")) f.classList.toggle("chosen", f === figure);
    for (const f of document.querySelectorAll("figure")) { const b = f.querySelector(".large"); if (b) b.textContent = f === figure ? "Back" : "Fill"; f.fit?.(); }
  }

  /* ---------- one diagram ---------- */
  async function draw(figure, kind, source) {
    figure.textContent = "";
    const flipPaper = () => { figure.classList.toggle("paper-light"); draw(figure, kind, source).catch((e) => failed(figure, source, e)); };
    if (kind === "text-diagram") {
      const pre = el("pre", { className: "drawn", textContent: source });
      pre.style.position = "absolute"; document.body.append(pre); // measured on the page before it is placed
      const w = pre.offsetWidth, h = pre.offsetHeight; pre.remove(); pre.style.position = "";
      return zoomable(figure, pre, w, h, flipPaper);
    }
    if (kind === "svg") {
      // Shown as a picture. Pictures can't run code or load anything.
      const img = el("img", { alt: "Pasted SVG picture" });
      const text = /xmlns\s*=/.test(source.slice(0, 2000)) ? source : source.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
      await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error("This SVG is incomplete or damaged. Copy the whole of it, from <svg to </svg>.")); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text); });
      return zoomable(figure, img, img.naturalWidth || 600, img.naturalHeight || 400, flipPaper);
    }
    const { svg, notes } = await drawMermaid(source, figure);
    const holder = el("div"); holder.innerHTML = svg; holdLinks(holder);
    const s = holder.querySelector("svg"), v = s.viewBox.baseVal;
    const w = v?.width || 600, h = v?.height || 400;
    s.style.maxWidth = "none"; s.setAttribute("width", w); s.setAttribute("height", h);
    if (notes.length) figure.append(el("p", { className: "mended", textContent: `Drawn with small corrections: ${notes.join(", ")}. Your saved text is unchanged.` }));
    zoomable(figure, s, w, h, flipPaper);
  }

  function failed(figure, source, error) {
    const why = String(error?.message || error).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 3).join(" ").slice(0, 400);
    figure.textContent = "";
    figure.classList.add("failed");
    figure.append(el("p", { textContent: "This diagram couldn't be drawn." }), el("p", { className: "why", textContent: why }),
      el("p", { textContent: "Ask the AI to correct its Mermaid code and give it the message above. Here is the text as pasted:" }), el("pre", { textContent: source }));
  }

  /* ---------- notes ---------- */
  const NOT_DRAWN = { plantuml: "PlantUML", puml: "PlantUML", dot: "Graphviz", graphviz: "Graphviz", d2: "D2" };
  const md = globalThis.markdownit({ html: false, linkify: true, breaks: true }); // html: false shows any HTML as plain words
  const found = [];
  md.renderer.rules.fence = (tokens, i) => {
    const kind = tokens[i].info.trim().split(/\s+/)[0].toLowerCase(), text = tokens[i].content.replace(/\n$/, "");
    if (["mermaid", "svg", "text-diagram"].includes(kind)) { found.push({ kind, text }); return `<figure data-n="${found.length - 1}"></figure>`; }
    const note = NOT_DRAWN[kind] ? `<p class="mended">${NOT_DRAWN[kind]} can't be drawn here. Ask the AI for a Mermaid version.</p>` : "";
    return `${note}<pre><code>${md.utils.escapeHtml(text)}</code></pre>`;
  };
  // Pictures on the internet are not loaded: loading one tells its server that you opened this note.
  md.renderer.rules.image = (tokens, i) => {
    const src = tokens[i].attrGet("src") || "", alt = md.utils.escapeHtml(tokens[i].content || "picture");
    return /^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(src) ? `<img alt="${alt}" src="${md.utils.escapeHtml(src)}">` : `<span class="picture">[picture not loaded: ${alt}]</span>`;
  };

  /** The colors picked in Settings, on top of theme.css. Only plain colors for names that start with two dashes. */
  function paint(colors) {
    const root = document.documentElement;
    root.removeAttribute("style");
    for (const [k, v] of Object.entries(colors && typeof colors === "object" ? colors : {})) if (/^--[a-z0-9-]{1,40}$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)) root.style.setProperty(k, v);
  }

  async function show({ id, text, theme, colors, ticks, turn }) {
    if (turn !== latest) return;
    document.documentElement.dataset.theme = theme === "light" ? "light" : "dark";
    paint(colors);
    found.length = 0;
    const html = md.render(globalThis.DiagramSource.toMarkdown(text));
    const parts = [...found];
    out.innerHTML = html; holdLinks(out);
    for (const li of out.querySelectorAll("li")) { // [ ] and [x] lists
      const t = li.firstChild?.nodeType === 3 ? li.firstChild : li.querySelector(":scope > p")?.firstChild;
      const m = t?.nodeType === 3 && /^\[([ xX])\]\s/.exec(t.nodeValue);
      if (m) { t.nodeValue = t.nodeValue.slice(m[0].length); const box = el("input", { type: "checkbox", disabled: !ticks, checked: m[1] !== " " }); box.setAttribute("aria-label", t.nodeValue.trim() || "Done"); (t.parentNode).insertBefore(box, t); li.classList.add("task"); }
    }
    const boxes = [...out.querySelectorAll("li.task > input, li.task > p > input")];
    boxes.forEach((box, nth) => box.addEventListener("change", () => tell({ type: "tick", nth, count: boxes.length })));
    const figures = [...out.querySelectorAll("figure")];
    const only = figures.length === 1 && out.children.length === 1;
    document.body.classList.toggle("solo", only); document.body.classList.toggle("only", only);
    if (only) figures[0].classList.add("chosen");
    for (const f of figures) {
      const { kind, text: source } = parts[Number(f.dataset.n)];
      // Most SVG, and diagrams that bring their own colors, are made for white paper. Black lines vanish on dark.
      if (kind === "svg" || (kind === "mermaid" && globalThis.DiagramSource.ownColors(source) === "light")) f.classList.add("paper-light");
      try { await draw(f, kind, source); } catch (e) { if (only) document.body.classList.remove("solo"); failed(f, source, e); }
      if (turn !== latest) return; // something newer is already on its way
    }
    tell({ type: "shown", id, diagrams: figures.length, failed: out.querySelectorAll("figure.failed").length });
  }

  addEventListener("resize", () => { for (const f of document.querySelectorAll("figure")) f.resized?.(); });
  addEventListener("pointerdown", () => tell({ type: "pressed" }), true); // brings this window to the front
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.repeat) tell({ type: "escape" }); });

  let queue = Promise.resolve();
  addEventListener("message", (e) => {
    if (e.source !== parent || e.data?.type !== "show" || typeof e.data.text !== "string") return;
    const msg = { ...e.data, turn: ++latest };
    queue = queue.then(() => show(msg)).catch((err) => { out.textContent = String(err?.message || err); });
  });
  tell({ type: "ready" });
})();
