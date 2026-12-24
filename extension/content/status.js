/**
 * content/status.js: the only code that runs inside the AI sites.
 * It looks for "working", "waiting for your OK" and "finished", and reports that one word with the chat's name and address.
 * The name is the tab's title. Claude Code gives every tab the same title, so there it is the session's name at the top of the page.
 * It never reads messages or files, adds nothing to the page, clicks nothing and makes no network requests.
 */
(function () {
  "use strict";
  const site = AISites.find(location.origin, location.pathname);
  if (window.top !== window || !site) return;

  const alive = () => { try { return Boolean(chrome.runtime?.id); } catch { return false; } };
  const approval = new RegExp(AISites.APPROVAL, "i"), ifRefusable = new RegExp(AISites.APPROVAL_IF_REFUSABLE, "i"), refusal = new RegExp(AISites.REFUSAL, "i");
  const buttons = ["button", ...(site.buttons || [])].join(","), working = [...AISites.WORKING, ...(site.working || [])].join(","), workingLabel = new RegExp(AISites.WORKING_LABEL, "i");
  let sent = "", status = "", path = location.pathname, quietSince = 0, lastRun = 0, timer = 0;

  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };

  /** The page. For a site that needs it, also the sealed parts inside it, each of which is watched from then on. */
  const watched = new WeakSet();
  function parts() {
    const all = [document];
    if (site.deep) for (let i = 0; i < all.length; i++) for (const el of all[i].querySelectorAll("*")) if (el.shadowRoot) {
      all.push(el.shadowRoot);
      if (!watched.has(el.shadowRoot)) { watched.add(el.shadowRoot); observer.observe(el.shadowRoot, WATCH); }
    }
    return all;
  }

  function look() {
    let maybe = "", canRefuse = false, busy = false;
    const all = parts();
    for (const part of all) for (const b of part.querySelectorAll(buttons)) {
      if (!busy && workingLabel.test((b.getAttribute("aria-label") || "").trim()) && visible(b)) busy = true;
      if (b.disabled) continue;
      const words = (b.textContent || b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (words.length > 24) continue;
      if (approval.test(words) && visible(b)) return { status: "attention", detail: words };
      if (!maybe && ifRefusable.test(words) && visible(b)) maybe = words;
      if (!canRefuse && refusal.test(words) && visible(b)) canRefuse = true;
    }
    if (maybe && canRefuse) return { status: "attention", detail: maybe };
    if (!busy) busy = all.some((part) => [...part.querySelectorAll(working)].some(visible));
    if (busy) return { status: "working", detail: "" };
    return { status: "idle", detail: "" };
  }

  /** Asked again each time: one tab can go from a Claude chat to a Claude Code session without loading a new page. */
  function chatName() {
    const where = AISites.find(location.origin, location.pathname)?.name;
    const shown = where ? [...document.querySelectorAll(where)].find(visible)?.textContent.replace(/\s+/g, " ").trim() : "";
    return (shown || document.title).slice(0, 200);
  }

  const send = (msg) => { if (alive()) chrome.runtime.sendMessage(msg).catch(() => {}); else stop(); };

  function check() {
    lastRun = Date.now();
    if (!document.body) return;
    if (location.pathname !== path) { path = location.pathname; quietSince = 0; } // status is kept: a new chat gets its address while the AI is working
    const now = look();
    if (now.status === "idle" && status === "working") {
      // A short pause between steps is not "finished". Wait for 2.5 quiet seconds.
      if (!quietSince) { quietSince = Date.now(); send({ type: "SETTLING" }); return; }
      if (Date.now() - quietSince < 2500) return;
    }
    quietSince = 0;
    status = now.status;
    const report = { type: "STATUS", status, detail: now.detail, path, title: chatName() };
    const same = JSON.stringify(report);
    if (same !== sent) { sent = same; send(report); }
  }

  function soon() {
    if (Date.now() - lastRun >= 1000) return check();
    if (!timer) timer = setTimeout(() => { timer = 0; check(); }, 1000);
  }

  const WATCH = { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-label", "data-testid", "disabled", "data-is-streaming", "data-message-streaming", ...(site.deep ? ["class"] : [])] };
  const observer = new MutationObserver(soon);
  observer.observe(document.documentElement, WATCH);
  const interval = setInterval(check, 2000);
  function stop() { observer.disconnect(); clearInterval(interval); clearTimeout(timer); }

  addEventListener("pagehide", () => send({ type: "GONE" }));
  addEventListener("pageshow", (e) => { if (e.persisted) { sent = ""; check(); } });
  // Chrome slows timers in hidden tabs. A nudge from the background is not slowed.
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || msg?.type !== "PING") return;
    if (msg.again) sent = "";
    check(); reply(true);
  });
  check();
})();
