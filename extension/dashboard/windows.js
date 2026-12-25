/**
 * dashboard/windows.js: a movable window. Drag the header to move it, drag any corner to resize it.
 * With the keyboard: focus the header, then arrow keys move it and Shift with arrow keys resizes it.
 */
import { el } from "./ui.js";
const STEP = 10; // everything lines up on a 10-pixel grid
const FASTEST = 1100, HALF = 200; // how the desk scrolls along with a window: pixels a second at most, and how far past the edge gives half of that
const snap = (v) => Math.round(v / STEP) * STEP;

/** at() gives the window's { x, y, w, h, z }, changed in place. changed(final) is called while and after moving. toFront() returns the next z, and raised() is called after it was used.
 *  Only for a widget: pressed() is called for a click on the header that didn't move anything. carried(event) is called while it is moved, and dropped(event) says true if it was let go on something that takes it. */
export function floatingWindow({ at, name, className = "", header, body, minW = 220, minH = 120, changed, raised, toFront, pressed, carried, dropped }) {
  const bar = el("header", { class: "win-bar", tabIndex: 0, "aria-label": `${name}. Arrow keys move, Shift and arrow keys resize.` }, header);
  const root = el("section", { class: `win ${className}`, "aria-label": name }, bar, el("div", { class: "win-body" }, body),
    ["nw", "ne", "sw", "se"].map((c) => el("i", { class: `corner ${c}`, "data-corner": c })));
  const place = () => { const box = at(); Object.assign(root.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, zIndex: box.z }); };
  const front = () => { const box = at(), z = toFront(box.z); if (z !== box.z) { box.z = z; place(); raised(); } };

  /**
   * Follows the mouse. sides: the edges of the box that move with it, as "n", "e", "s" and "w".
   * When one of them passes the edge of the screen, the desk scrolls along, gently at first and faster the further past it is.
   * changed(false) makes the desk grow, so there is always more of it to scroll to.
   */
  function track(e, sides, move) {
    if (e.button) return;
    e.preventDefault();
    const start = { ...at() }, desk = root.closest(".desk"), fromX = e.clientX + desk.scrollLeft, fromY = e.clientY + desk.scrollTop;
    let mouse = e, frame = 0, before = performance.now(), left = desk.scrollLeft, top = desk.scrollTop, speedX = 0, speedY = 0, scrolled = false;
    const past = () => { const b = at(); return { n: desk.scrollTop - b.y, s: b.y + b.h - desk.scrollTop - desk.clientHeight, w: desk.scrollLeft - b.x, e: b.x + b.w - desk.scrollLeft - desk.clientWidth }; };
    const first = past(); // a box that is partly out of sight when you take it doesn't set anything moving by itself
    const speed = (side, now) => { const far = sides.includes(side) ? Math.max(0, now[side] - Math.max(0, first[side])) : 0; return FASTEST * far / (far + HALF); };
    // On the grid, except while the desk is scrolling: jumping from line to line would make the box shake.
    const step = (grid) => { move(start, mouse.clientX + desk.scrollLeft - fromX, mouse.clientY + desk.scrollTop - fromY, grid ? snap : Math.round); place(); };
    const tick = (time) => {
      const ms = Math.min(50, Math.max(0, time - before)), now = past(), ease = 1 - Math.exp(-ms / 110), wantX = speed("e", now) - speed("w", now), wantY = speed("s", now) - speed("n", now);
      before = time;
      speedX += (wantX - speedX) * ease; speedY += (wantY - speedY) * ease;
      if (!wantX && Math.abs(speedX) < 8) speedX = 0; if (!wantY && Math.abs(speedY) < 8) speedY = 0;
      if (Math.abs(desk.scrollLeft - left) > 2) left = desk.scrollLeft; if (Math.abs(desk.scrollTop - top) > 2) top = desk.scrollTop; // the wheel was used too
      if (speedX || speedY) {
        left = Math.max(0, Math.min(desk.scrollWidth - desk.clientWidth, left + speedX * ms / 1000)); top = Math.max(0, Math.min(desk.scrollHeight - desk.clientHeight, top + speedY * ms / 1000));
        desk.scrollLeft = left; desk.scrollTop = top; scrolled = true;
        step(false); changed(false);
      }
      frame = requestAnimationFrame(tick);
    };
    let went = false; // it was really moved. A hand is never quite still during a click
    const onMove = (ev) => { if (pressed && !went && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 4) return; went = true; mouse = ev; step(!speedX && !speedY); changed(false); if (sides === "nesw") carried?.(ev); };
    const end = (ev) => {
      cancelAnimationFrame(frame); removeEventListener("pointermove", onMove); removeEventListener("pointerup", end); removeEventListener("pointercancel", end);
      document.body.classList.remove("dragging");
      if (sides === "nesw" && pressed && !went) return ev.type === "pointerup" && pressed();
      if (sides === "nesw" && dropped?.(ev)) return; // it lies somewhere else now
      step(true); changed(true);
      if (scrolled) root.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" }); // all of it, where you let go
    };
    document.body.classList.add("dragging"); // stops the viewer boxes from swallowing the mouse
    addEventListener("pointermove", onMove); addEventListener("pointerup", end); addEventListener("pointercancel", end);
    frame = requestAnimationFrame(tick);
  }

  bar.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, input, select, textarea")) return;
    bar.focus({ preventScroll: true });
    track(e, "nesw", (s, dx, dy, fit) => { const box = at(); box.x = Math.max(0, fit(s.x + dx)); box.y = Math.max(0, fit(s.y + dy)); });
  });
  for (const c of root.querySelectorAll(".corner")) c.addEventListener("pointerdown", (e) => {
    const k = c.dataset.corner;
    track(e, k, (s, dx, dy, fit) => {
      const box = at();
      if (k.includes("e")) box.w = Math.max(minW, fit(s.w + dx));
      if (k.includes("s")) box.h = Math.max(minH, fit(s.h + dy));
      if (k.includes("w")) { const x = Math.min(s.x + s.w - minW, Math.max(0, fit(s.x + dx))); box.w = s.x + s.w - x; box.x = x; }
      if (k.includes("n")) { const y = Math.min(s.y + s.h - minH, Math.max(0, fit(s.y + dy))); box.h = s.y + s.h - y; box.y = y; }
    });
  });
  bar.addEventListener("keydown", (e) => {
    const d = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!d || e.target !== bar) return;
    e.preventDefault();
    const box = at();
    if (e.shiftKey) { box.w = Math.max(minW, box.w + d[0]); box.h = Math.max(minH, box.h + d[1]); } else { box.x = Math.max(0, box.x + d[0]); box.y = Math.max(0, box.y + d[1]); }
    place(); changed(true);
  });
  root.addEventListener("pointerdown", front, true); // a press inside a drawn note comes through viewer-frame.js instead
  place();
  return { root, place, front };
}
