# How it works

Version 1.1, 25 December 2026. For anyone changing this extension: a developer, or an AI chat.

Plain JavaScript modules. No build step, no framework, no packages to install. Edit a file, press the round arrow on `chrome://extensions`, done.

All paths below are inside `extension/`, unless they say otherwise. **Don't open `viewer/vendor/*.js`:** they are other people's code, 2.7 MB, on very few lines.

## 1. The parts

```mermaid
flowchart LR
  subgraph site["AI site (Claude, ChatGPT, Gemini)"]
    S["content/status.js<br/>watches for: working, needs OK, finished"]
  end
  B["background.js<br/>checks every message, keeps the board, gives alerts"]
  subgraph dash["dashboard.html"]
    P["pages, windows, board, library, settings"]
  end
  V["viewer/viewer.html<br/>locked: no requests, no storage, no extension access"]
  D[("Chrome storage<br/>on disk")]
  M[("Chrome storage<br/>in memory")]
  O["offscreen.html<br/>plays sounds"]
  G["GitHub tab<br/>no code runs in it"]
  S -->|"status, name, address"| B
  G -->|"address, title and icon, from Chrome, if allowed"| B
  B --> M
  B -->|"the first page, on install"| D
  B --> O
  P <--> D
  P <--> M
  P -->|"go to chat, open widget, temporary name, status"| B
  P -->|"text to draw"| V
  V -->|"drawn, a link was clicked, a box was ticked"| P
```

## 2. Files

| File | Job |
|---|---|
| `manifest.json` | Permissions, sites, and the security rules Chrome enforces |
| `background.js` | The worker. Message tables, live chats and their temporary names, GitHub tabs (`lookAtGitHub`), opening widgets, alerts, reminders |
| `config/sites.js` | **Data only.** Sites, the page markers that mean "working" or "needs OK", and `GITHUB`: which addresses are runs, and which icon means what |
| `content/status.js` | The only code inside the AI sites. Reports one word |
| `lib/store.js` | All saved data: shapes, checking, saving, backup, `savedBy()`: whose data is this?, `upgrade()` from 1.0, and `webAddress()`: may this be a widget? |
| `lib/diagram-source.js` | Pure text functions: what was pasted, putting diagrams in fences, mending Mermaid (`mend`), spotting what it would draw wrongly (`misread`) |
| `lib/colors.js` | Turns the 8 colors picked per theme into all the shades the page needs, and measures contrast |
| `lib/sounds.js` | Built-in chimes, made by code, and your own sounds. There is no sound file in the project |
| `offscreen.html`, `offscreen.js` | Invisible page that plays sound for the worker |
| `theme.css` | **Drop-in styleguide.** Every color, font, radius, shadow, grid, provider badge, sticky-note tint and diagram canvas token (dark & light) |
| `dashboard.html`, `dashboard.css` | The dashboard markup and layout structure (reads all visual tokens from `theme.css`) |
| `dashboard/app.js` | Starts each part on its own, so one that fails can't stop the others. Refuses to touch another version's data. Drag onto the desk, changes from other tabs |
| `dashboard/access.js` | The two permissions that are off until you press a button: GitHub, and website icons |
| `dashboard/beside.js` | Knows whether a chat is open beside the page, and whether the page is narrow |
| `dashboard/closing.js` | The Escape key and its order, the message about closing a chat, and **Reopen**: after Escape closed a window, and after Chrome's own × closed a chat |
| `dashboard/editor.js` | The box you write in: Markdown that takes shape while you type, boxes to tick, undo |
| `dashboard/help.js` | The **?** button: how to do each thing (`HOW`), what is new (`NEWS`), the list of shortcuts, and the `?` and `/` keys |
| `dashboard/labels.js` | The short label of each button. The text is in `data-tip` |
| `dashboard/kinds.js` | The four kinds in the library, their names and icons, which one an item is (`kindOf`), and ticking a box in a text (`tickBox`) |
| `dashboard/pages.js` | Pages and their two arrangements, note and diagram windows, which one is selected, sticky notes, remembered sizes, deleting, the "New page" and "Paste a diagram" dialogs, Tidy up |
| `dashboard/windows.js` | A window that moves and resizes from 4 corners, by mouse or keyboard. Scrolls the desk along when it is dragged past an edge |
| `dashboard/board.js` | The Kanban board and its cards |
| `dashboard/widgets.js` | Widgets: making, opening and moving them, the top row, their icons, and the folder for what you add from them |
| `dashboard/library.js` | Sidebar: folders, order, sorting, favorites, search, adding `.md` files, copying a prompt |
| `dashboard/files.js` | Making `.md` files: the **Paste to MD** box, downloads from the library, and safe file names |
| `dashboard/settings.js` | Settings, sounds, colors, logo, GitHub, widgets, backup and restore |
| `dashboard/viewer-frame.js` | The dashboard's side of the locked viewer. Distrusts everything it gets back |
| `dashboard/ui.js` | `el()`, the line icons, dialogs, small menus (`menu`), toasts |
| `viewer/viewer.html`, `viewer/viewer.js`, `viewer/viewer.css` | The locked page that draws Markdown and diagrams, zoom and pan |
| `viewer/lock.js` | Runs first in the locked page and switches off WebRTC, which Chrome's policy doesn't cover |
| `viewer/vendor/` | `mermaid.min.js`, `markdown-it.min.js`, licences, and `SOURCES.md` with versions and fingerprints |

## 3. Saved data

`lib/store.js` is the only place that knows these shapes. Everything read passes through `clean.*`, which replaces wrong types with defaults and never shortens text.

| Key | Holds | Written by |
|---|---|---|
| `settings` | alerts, quiet hours, reminders, sounds, theme, `openIn` (`beside` or `tab`: what **Go to chat** does), `openWidgets` (the same for a widget), `github` (`off`, `runs` or `all`), `sort` (`by`, `newest`, `favorites`), `newsSeen`, `closeTip` (the message about closing a chat), `colors` (`dark-bg` and so on; empty means as in `theme.css`) | dashboard |
| `logo` | `dark` and `light`, each a picture as a `data:` address | dashboard |
| `folder:<id>` | `kind` (the tab where it was made), `name`, `order`, `open`, `fav` | dashboard |
| `item:<id>` | `kind` (`note`, `prompt` or `sticky`), `folder`, `title`, `body`, `order`, `createdAt`, `updatedAt` (the text or title changed; not a new size or star), `fav`, `size` and `halfSize` (how large its window was last, on a full page and beside a chat), `view` (a note or prompt was last shown in View), `diagram`, and `color` for a sticky note | dashboard |
| `widget:<id>` | `name`, `url`, `icon` (a small PNG as a `data:` address, or empty), `folder` and `ask` (where notes added from it go, and whether to ask), `top` (in the top row), `order` | dashboard |
| `page:<id>` | `title`, `order`, `windows`: `type` (`board`, `item` or `widget`), `item`, position, size, `z`, and `half`: the same five for when a chat is open beside the page, with `full` if it fills the width | dashboard |
| `schema` | `4`: the shape of all this, not the extension's version (`SHAPE` in `lib/store.js`) | background, dashboard after an update, restore |
| in memory: `chats` | live status of each open chat, with its name and address | background |
| in memory: `temps` | by chat address (or `new:<tab>` until a chat has one): `name`, what you typed in **Name (temp)**, and `muted` | background |
| in memory: `widgetTabs`, `places` | the tab each widget opened, and how a tab was pinned or grouped before it was put beside the page | background |

Chrome clears its memory storage when it closes and when the extension is reloaded or updated.

- **Another version's data is never written to.** `savedBy()` says whose it is. Anything but "this version" or an empty store is left alone: the dashboard shows a message, and `mayWrite()` stops the background. An older version that guesses at newer data erases it.
- **From 1.0 (shape 3) to 1.1 (shape 4):** `upgrade()` runs in the background after an update and in the dashboard when it opens, whichever is first, behind a lock. It removes only the board's `half`, whose saved width no longer fitted, and sets `schema`. New fields get their defaults in `clean.*` when something is read, so nothing else is rewritten.
- **Nothing on a card is saved.** The chat's name comes from its site. Your temporary name and mute live in Chrome's memory. `SET_TEMP` carries the address you typed for, so if the tab turns to another chat meanwhile, the words stay with the right one.
- **One key per thing.** That is what stops two dashboards from erasing each other's work. Keep it that way.
- Sounds are in IndexedDB, database `ai-session-command-center`, store `sounds`.
- A note and a diagram are the same thing (`kind: "note"`). `kindOf()` in `dashboard/kinds.js` decides which tab it is under. Something saved with **Paste a diagram** has `diagram: true` and is a diagram. For the rest it goes by the text. A folder shows up under every tab it holds something for.
- **View or Edit** is saved with a note or prompt as `view`. A diagram always opens in View. `opensAs()` in `dashboard/pages.js` decides. `shownAs` holds it while the page is on screen, so a note doesn't flip to View while you are pasting a diagram into it.
- **The desk grows while you drag.** `track()` in `dashboard/windows.js` scrolls it and `stretch()` in `dashboard/pages.js` makes room. The window leaves the grid while the desk scrolls, or it would shake. `HALF` and `FASTEST` set the speed.
- **`half`** exists only once you have moved something beside a chat. Until then `arrange()` works the places out each time. Always read a window's place through `boxOf(w)`, never from `w` itself. `fill()` gives the board, and whatever has `full`, the width there is now.
- **The editor owns its text.** `beforeinput` is stopped, the change is made in a string, and only the lines that differ are drawn again. Input methods can't be stopped: there `sync()` reads the page back. Use `editor()`'s `set()`, `value` and `focused()`, never its elements.
- **A card for a GitHub tab** is a chat with `site: "github"` and `shown`: what its icon meant last. Its status changes only when `shown` does, so a card you drag stays put. An alert is given only when `shown` goes from `working` to a result.

## 4. Messages

| From | Message | Meaning |
|---|---|---|
| status.js | `STATUS { status, detail, path, title }` | `working`, `attention` or `idle` |
| status.js | `SETTLING` | It went quiet: check again in 3 seconds |
| status.js | `GONE` | The page is closing or reloading |
| dashboard | `OPEN_WIDGET { id, beside }` (opens a saved widget's address, or its tab again), `FORGET_WIDGET { id }`, `FIND_GITHUB` (look for GitHub tabs now) | What you pressed |
| dashboard | `GO_TO { tabId, beside }` (shows it beside the sender, or in its own tab if `beside` is false), `PUT_BACK`, `FULL_TAB { tabId }` (`PUT_BACK`, and then goes to the chat), `REOPEN { key }` (an AI site's address, opened again behind the page), `SET_STATUS`, `SET_TEMP { tabId, key, patch }` (your temporary name for a chat, or mute), `CHECK_TABS` | What you pressed |
| background to status.js | `PING { again }` | Look now. Chrome slows timers in hidden tabs |
| background to offscreen | `PLAY { sound, volume }` | |
| dashboard to viewer | `show { id, text, theme, colors, ticks }` | By `postMessage` |
| viewer to dashboard | `ready`, `shown { diagrams, failed }`, `link { url }`, `pressed` (bring me to the front), `escape` (the key was pressed in the box), `tick { nth, count }` (a box was ticked: its number, and how many there are) | Anything else is ignored |

Each sender has its own table in `background.js`. A request that isn't in the sender's table is ignored.

## 5. Security rules

| Rule | Where | Why |
|---|---|---|
| No `host_permissions`, no `scripting`, no `tabs` | manifest | The background can't fetch from the AI sites or run code in them |
| GitHub is an *optional* host permission, asked for by a click in Settings | manifest, `dashboard/access.js` | Nobody who doesn't use it grants it. With it Chrome tells `background.js` a GitHub tab's address, title and icon. That is all it is used for: no content script, and `connect-src 'none'` still blocks every request (tested) |
| `favicon` is optional too | manifest, `dashboard/widgets.js` | It could show which sites someone visited. Only the icons of widgets are read |
| A widget's address must pass `webAddress()` when it is typed, read from storage, restored and opened | `lib/store.js`, `background.js` | Only `https`, so nothing that runs code or opens a file, and no password in it |
| A tick from the viewer is a number, checked by `tickBox()` | `viewer-frame.js`, `kinds.js` | A taken-over viewer could at worst tick or untick boxes that exist. It can't write |
| `connect-src 'none'` | manifest, both policies | Extension pages and the viewer can't send requests |
| WebRTC is switched off in the viewer | `viewer/lock.js` | `connect-src` doesn't cover it, so code that took over the viewer could send text out. Tested: it can't be switched back on, also not through a frame |
| `trusted-types 'none'` on the dashboard | manifest | Chrome blocks HTML injection. Use `el()` and `textContent` |
| Pasted text is formatted only in the sandbox page | `viewer/` | If a diagram ever ran code, it couldn't reach what you saved. `viewer.js` is the only file that may use `innerHTML` |
| Pasted SVG is shown in an `<img>` | `viewer.js` | Pictures can't run code or load anything |
| A chat is never embedded in the page. It is its own tab beside it, through `chrome.tabs.createSplit` | `openBeside()` in `background.js` | The AI sites forbid embedding, and getting around that would switch off their whole security policy |
| The dashboard may show pictures only from its own folder or as `data:` | manifest | The logo. A picture of either kind can't contact a server, and an SVG shown this way can't run code |
| Your colors reach the viewer only as `#rrggbb` for names that start with `--` | `paint()` in `viewer.js` | Nothing else can be slipped into its styles |
| Pictures from the internet are not loaded | `viewer.js`, policy | Loading one tells its server that the note was opened |
| The clipboard is only written to, and only by `copyPrompt()` | `dashboard/library.js` | A click on a prompt copies it. That needs no permission. Reading the clipboard would, and it can hold passwords. A test allows this one line and no other. The editor handles the copy, cut and paste keys itself, with the words Chrome hands it for that key press only |
| No real link is left in the viewer. `holdLinks()` moves each address to `data-url`, and a click or Enter reports it | `viewer.js` | Chrome opens real links by itself: with the mouse wheel, from the right-click menu, or when one is dragged to the tab bar |
| The dashboard shows a link's full address and asks first | `viewer-frame.js` | Only `http` and `https` |
| No text can freeze or stop the dashboard | `lib/diagram-source.js`, `kindOf()`, `app.js` | It checks every saved text when it opens, so one bad file could lock you out of everything |
| The storage areas are closed to page scripts | top of `background.js` | A taken-over AI page can't read the library |
| A temporary name goes through `SET_TEMP`, and only the dashboard may send it | `background.js`, `board.js` | A page can't put words on a card |

**Not enforced by Chrome:** `content/status.js` runs inside the AI page and follows that page's network rules, not the extension's. It makes no requests today. A test checks the source for them. Keep it that way.

**A gap that is left:** code that had taken over the viewer could still make Chrome look up an address (`<link rel="dns-prefetch">` or `preconnect`), and hide text in it. Tested in Chromium 159: neither the policy nor `x-dns-prefetch-control` stops it. `SECURITY.md` says so.

## 6. Common changes

**A site stopped showing "working" or "needs OK".** Edit `WORKING` or `APPROVAL` in `config/sites.js`. A word that ordinary buttons also use goes in `APPROVAL_IF_REFUSABLE`, which counts only while a `REFUSAL` word is showing too. `WORKING_LABEL` is the same for buttons that say it in words. You need one fact from the real page: what is on screen only while the AI writes. Right-click the stop button and choose **Inspect**. Don't guess.

**Add an AI site.** Add it to `SITES` in `config/sites.js` and to `matches` in the manifest. That is new access: explain it in `README.md` and `SECURITY.md`. If the site builds its page from sealed parts ("shadow DOM"), set `deep: true`: `status.js` then looks inside them too. That costs a walk through the whole page at most once a second, so use it only where it is needed. `buttons` and `working` add markers for that site only. `name` is for a site whose tab always has the same title, like Claude Code: it says where the page shows the chat's name.

**GitHub changed its icons.** Edit `GITHUB.icons` in `config/sites.js`. A card that says "no result yet" names the icon it saw when you point at those words.

**A new row in Help.** Add it to `HOW` in `dashboard/help.js`. A new version needs its own `NEWS` there, and the dot on **?** then shows by itself.

**A new kind of window.** Give it a `type` in `clean.page` (`lib/store.js`), build it in `drawPage()` (`dashboard/pages.js`) with `floatingWindow()`, and return `{ root, place, refresh }`, plus `close` if Escape may close it. `refresh()` must not touch a box someone is typing in.

**A new mistake in AI-made diagrams.** Add an example to `slip` in `tests/diagrams.mjs`, watch it fail, then extend `mend()` in `lib/diagram-source.js`. `mend()` is used only after Mermaid has refused the original. If Mermaid accepts it but draws it wrongly, extend `misread()` too, and add it to `words` with the words that must be visible.

**Changing the look (a new styleguide).** Every font, color, border, corner, shadow, desk grid, sticky-note color and diagram color is a variable in `theme.css`. Both `dashboard.html` and `viewer/viewer.html` load it. Three blocks to fill: dark, light, and `.paper-light` (a diagram on white while the theme is dark; keep it the same as the diagram colors in the light block). Touch `dashboard.css` or `viewer/viewer.css` only to change the layout.

The color pickers in **Settings** lie on top of `theme.css`: `shades()` in `lib/colors.js` sets variables on the page itself. If a new styleguide adds a color that should follow the pickers, add it there. An AI's color is `--prov-<name>` (bar and button), `-text` (words), `-tile` (behind them) and `-on` (words on the full color, for the card of the open chat). The `--loud` colors are for messages that must not be missed: the opposite of the page.

**An icon.** Icons are single paths on a 20 by 20 grid in `ICONS` in `dashboard/ui.js`. A button that shows only an icon must be made with `iconButton()`, so that it has a name. Every other button gets a `tip`: what it does, in a few words. Don't use `title`, because Chrome's own label would show as well.

**A new built-in sound.** Add its name to `BUILT_IN` and its tones to `synth()` in `lib/sounds.js`. Don't add a sound file, unless its own page says CC0: the project's license lets anyone pass on everything in it, and most free sound sites forbid that.

**A shortcut.** Add it to `SHORTCUTS` in `dashboard/help.js` and to section 7 of `HOW-TO-USE.md`. A test compares the two. Something new that Escape should close goes into `escape()` in `dashboard/closing.js`, which also decides the order.

**The board at half width.** Sizes are decided by the board's own width (`@container board` in `dashboard.css`), not the window's, so it also works when the tile is made narrow.

**Diagram colors.** `mermaidConfig()` in `viewer/viewer.js` reads the `--diagram-*` variables and hands them to Mermaid's "base" theme, the only one that takes its colors from outside. `--diagram-node` is a box, `--diagram-sub` a group, and `--diagram-1` to `--diagram-6` are for things told apart by color: pie slices, mind-map and git branches, gantt and chart bars, notes. `--diagram-ink` is written on all of them, so keep at least 4.5 to 1 contrast (a test checks it). Colors must be written as `#rrggbb`. The actor dots in a journey, and C4, architecture and sankey diagrams, keep Mermaid's own colors. A diagram that sets its own theme or colors (`ownColors()` in `lib/diagram-source.js`) is left as its author made it.

**Another download.** Use `download()` and `fileName()` in `dashboard/files.js`. A download starts from a press of a button, needs no permission, and must hold only text you pasted or saved. One file per press: Chrome asks before allowing several.

**A new sticky-note color.** Add its name to `COLORS` in `lib/store.js`, add its `--sticky-<name>` and `--sticky-<name>-bar` variables to both dark and light blocks in `theme.css`, and wire `.win-sticky[data-color="…"]`, `.dot.…` and `[data-color="…"]` (the library's icon) in `dashboard.css`. Check that the dots still fit the smallest note (160 pixels wide, set in `stickyWindow()` in `dashboard/pages.js`).

**A new button in a dialog.** In `dialog()`, the last button is the one the Enter key presses. Never put a delete last unless the dialog only asks about deleting.

**A new setting.** Add its default to `DEFAULTS` in `lib/store.js`. Old saved settings pick it up by themselves.

**Changing a saved shape.** Raise `SHAPE` in `lib/store.js`, and write the step from the old shape in `upgrade()` and `readBackup()`, both in that file. `savedBy()` must know the old shape. Never drop anyone's text. Older versions leave the newer data alone, and say so.

### Updating the outside libraries

Only for a security fix, or something that is really needed.

1. **Wait two weeks after a release**, unless it fixes a security problem. A tampered release is usually found in its first days, and this extension has no automatic updates to repair a bad choice. Release dates: `npm view mermaid time`.
2. `npm pack <name>@<version>`, compare the SHA-512 with the one `npm view` shows, and run `npm audit`.
3. Copy `dist/mermaid.min.js`, or markdown-it's `dist/browser/markdown-it.umd.min.js`, to `viewer/vendor/`.
4. Update `SOURCES.md` there, and `THIRD-PARTY-NOTICES.md` in the main folder.
5. Run all tests and look at the pictures. New versions have changed the output before: version 13 of Mermaid keeps its colors in the SVG's own `style`, so `viewer.js` must leave that in place.

**An exception in 1.0:** Mermaid 13.0.0 (published 16 December 2026) and markdown-it 15.2.1 (23 December 2026) were added on 23 December, before this rule. Both files match npm's, and `npm audit` reported nothing on 24 December. Run `npm audit` again after 6 January 2027. On 25 December, for version 1.1, it reported nothing, and the files' fingerprints were the same.

## 7. Tests

```
cd tests
npm i playwright && npx playwright install chromium
node run.mjs
node more.mjs
node editor.mjs
```

Needs Node 20 or later and openssl. If Playwright is installed elsewhere, set `PLAYWRIGHT_PATH` to its folder. If its Chromium can't be downloaded, set `CHROMIUM_PATH` to a Chromium program: Google Chrome itself no longer loads extensions this way. `run.mjs` takes about 6 minutes, the other two about 2 each. `node run.mjs <folder>` tests a copy somewhere else.

`run.mjs` is one long run in one browser: each part starts from what the last one left. Put a new check beside related ones, and leave the page as you found it.

`more.mjs` covers what came with 1.1. Chrome asks a person before it gives the two optional permissions, so it runs a copy of the extension that has them from the start, and then checks that the real one has nothing and asks. `editor.mjs` plays random keys in the note editor and in Chrome's own text box, side by side, and compares them. A different number as the last argument gives different keys: `node editor.mjs ../extension 25 7`.

`node docs-pictures.mjs` takes the pictures of the desk in the guides again.

`node look.mjs` takes pictures of the main screens into `tests/pictures`. Look at them after every change: tests have passed here while a drawing was off-screen.

The tests use fake copies of the AI sites on your own computer and invented data. They cover every diagram type and mistake in `tests/diagrams.mjs`, attacks on the viewer (including one that assumes it is fully taken over), every way to open a link, pages, windows, library, sticky notes, board, names on cards, how notes open again, resizing and moving diagrams, dragging past the edge, a chat beside the page and every way to close it, Escape and what it closes, shortcuts, labels, copying a prompt, sealed parts of a page, colors and logo, two dashboards, backup, updates and going back to an older version, files made to break it, permissions, and whether these guides match the code.

Then run `node check-extension.mjs ../extension`, which looks for common security mistakes. Expect 0 to fix and 6 to look at: the two vendor files, `innerHTML` twice in `viewer/viewer.js`, and `postMessage(…, "*")` once on each side of the viewer. A sandbox page has no address, so the receiver can't be named.

## 8. Known limits

- **GitHub cards were tested on stand-in pages only.** The names of its icons come from a script from 2020. The maintainer confirmed that the icon changes by itself in a background tab. If Chrome has put a tab to sleep, nothing changes until it is opened.
- A run that waits for someone's approval shows whatever icon GitHub gives it, most likely the orange one, so it stays in Working.
- After Chrome restarts, a widget no longer knows the tab it had opened, and opens a new one.
- Chrome gives a site's icon only after a visit. Until then, and for a site without one, the widget shows a letter.
- In the editor, **Undo** in Chrome's Edit menu is grey. The keys work.

- **ChatGPT can lose your place in a chat** when a file preview opens or closes. Others have reported it on ChatGPT's own page. The extension only watches chat pages and never scrolls them, so it doesn't correct this either.
- Google sends Workspace accounts from gemini.google.com to enterprise.gemini.google.com. Both are watched.
- **Escape reaches this page only while the cursor is on its side.** With the cursor in the chat, the key goes to the chat's site. Listening for it there would mean watching keys inside your chats, so the extension doesn't. The "Esc" hint on the button shows only while the key works.
- Chrome's own × on the chat's half can't be changed or stopped by an extension. It doesn't say how a tab was closed either, so **Reopen** is offered however the chat beside the page was closed.
- **The automatic tests don't open real, signed-in pages.** The markers in `config/sites.js` were looked up in public projects. The maintainer confirmed on 24 December 2026 that Claude, ChatGPT and Gemini work on real pages.
- A chat tab that was open before an install or update isn't seen until it is reloaded.
- A card's name is the tab's title, so it changes when the site changes that. Whether a tab notices a rename made elsewhere is up to the site. The maintainer saw it follow ChatGPT and Gemini on 24 December 2026.
- **Claude Code gives every tab the same title**, so there the name is read from the top of the page (`name` in `config/sites.js`, found in github.com/m-mizutani/cctitle, whose author checked it on 8 November 2026). It isn't confirmed on a real page by the maintainer yet. If the site changes it, the card says "Claude Code".
- A temporary name belongs to a chat's address. A chat that gets a new one, by moving into a ChatGPT project for example, starts without it.
- A temporary name on a brand-new chat follows it if the AI starts working within 15 seconds of the address changing. Otherwise it stays with the tab, and goes when the tab closes.
- If the same note is edited in two dashboards at the same moment, the last one wins for that note.
- Mermaid sometimes accepts a mistake and draws something else than was meant. `misread()` catches the two known cases: spaces in state names, and brackets in mind maps. There may be more.
- A chat beside the page needs Chrome 155 or later (`chrome.tabs.createSplit`). Older versions switch to its tab.
- A chat brought over from another window stays in this window after **Close chat**. If it was pinned or in a group, that is restored.
- PlantUML, Graphviz and D2 are not drawn.
- Text of more than 400,000 characters isn't checked for diagrams, and a line of more than 5,000 is never taken for one.
- In drawings made of characters, emoji can push lines out of place.
- `drawingAt()` in `lib/diagram-source.js` decides which lines belong to such a drawing. A label counts if it is set in from the edge or stands in columns. A full sentence, a list, a heading or a table doesn't. An odd drawing may still be cut: put it between two lines of ``` and it is always kept whole.
- Chrome allows about 10 MB of notes. The dashboard says so if a save fails.
- Saved data is not encrypted by the extension.
