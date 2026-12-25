/**
 * config/sites.js: how to tell what each AI site is doing. Data only.
 * THE FILE TO EDIT when a site changes its page and the board stops noticing "working" or "needs you".
 *
 * working    something on the page that is there only while the AI is writing
 * approval   words on a button that mean the AI is waiting for a yes. "Allow" and "Confirm" need a "Deny" or "Decline" beside them
 * newChat    addresses that many chats share before they get their own
 * name       where the page shows the chat's name, for a site whose tab always has the same title
 *
 * Only for a site that needs it:
 * deep       true if the site hides its buttons in sealed parts of the page ("shadow DOM"). They are then looked into as well
 * buttons    what counts as a button there, besides <button>
 * working    more markers, for that site only
 *
 * These are names the sites use in their own pages. They were looked up in December 2026 with the help of public projects:
 * github.com/voyager-crew/voyager, github.com/Contento-R/claude-code-web-archiver and, for the name of a Claude Code session,
 * github.com/m-mizutani/cctitle. No code from any of them is used here.
 * Codex on the web: no published source found, so it relies on the shared list. The automated tests don't open the real sites.
 *
 * GITHUB is different: no script runs in its pages. background.js looks only at a tab's address, title and icon, and GitHub changes
 * the icon of an Action run's page while it works. If a run stays in "Idle", point at the time on its card: it names the icon it saw.
 * The names of the icons were found in gist.github.com/tobbez/017bc8b455095f8e4b4f973b09d33ce2 (looked up on 25 December 2026).
 */
(function (g) {
  "use strict";
  const WORKING = [
    '[data-is-streaming="true"]',
    '[data-message-streaming="true"]',
    ".result-streaming",
    '[data-testid="codex-task-running"]',
    'button[data-testid="stop-button"]'
  ];
  // The same, for buttons that say it in words (their label for screen readers).
  const WORKING_LABEL = "^(?:stop|interrupt)$|\\bstop (?:generating|response|streaming)\\b|\\bcancel task\\b";
  const APPROVAL = "^(approve|approve plan|approve and run|allow once|allow always|always allow|allow tool|allow this time|allow for this chat|accept edits|accept all|grant permission|run command)$";
  // These words are also on ordinary buttons, so they count only while a button that says no is showing as well.
  const APPROVAL_IF_REFUSABLE = "^(allow|confirm)$", REFUSAL = "^(deny|decline)$";

  // The first entry whose origin and path match wins, so the more specific one comes first.
  const SITES = [
    { id: "claude_code", label: "Claude Code", sound: "claudeDone", origin: "https://claude.ai", path: "^/code(/|$)", newChat: "^/code/?$", name: "button[data-pane-title]" },
    { id: "claude", label: "Claude", sound: "claudeDone", origin: "https://claude.ai", path: "", newChat: "^/(new)?/?$" },
    { id: "codex", label: "Codex", sound: "codexDone", origin: "https://chatgpt.com", path: "^/codex(/|$)", newChat: "^/codex(/cloud)?/?$" },
    { id: "chatgpt", label: "ChatGPT", sound: "codexDone", origin: "https://chatgpt.com", path: "", newChat: "^/?$" },
    { id: "gemini", label: "Gemini", sound: "geminiDone", origin: "https://gemini.google.com", path: "", newChat: "^/(u/\\d+/)?(app|gem/[^/]+)?/?$" },
    // Google sends business accounts (Google Workspace) here instead. Its markers are what others recorded about Google's business
    // Gemini pages in December 2026 (github.com/kuratajr/gebridge-enterprise and github.com/astrathezero/gemini-enterprise-bridge). Not confirmed on this address.
    { id: "gemini", label: "Gemini", sound: "geminiDone", origin: "https://enterprise.gemini.google.com", path: "", newChat: "^/(u/\\d+/)?(app|gem/[^/]+|home(/cid/[^/]+)?)?/?$",
      deep: true, working: [".send-button.stop"], buttons: ["[role=button]", "md-icon-button", "md-filled-icon-button", "md-filled-tonal-icon-button", "md-text-button", "md-filled-button", "md-filled-tonal-button", "md-outlined-button"] }
  ];

  const GITHUB = {
    id: "github", label: "GitHub", runLabel: "GitHub Actions", origin: "https://github.com",
    run: "^/[^/]+/[^/]+/actions/runs/\\d+", // the page of one run, and everything under it
    icons: [["working", "favicon[\\w-]*pending"], ["done", "favicon[\\w-]*success"], ["attention", "favicon[\\w-]*(?:failure|error)"]],
    words: { working: "running", done: "passed", attention: "failed" }
  };

  const find = (origin, path) => SITES.find((s) => s.origin === origin && (!s.path || new RegExp(s.path).test(path))) || null;
  g.AISites = Object.freeze({ SITES, GITHUB, WORKING, WORKING_LABEL, APPROVAL, APPROVAL_IF_REFUSABLE, REFUSAL, find, origins: [...new Set(SITES.map((s) => s.origin))], isNewChat: (site, path) => new RegExp(site.newChat).test(path) });
})(globalThis);
