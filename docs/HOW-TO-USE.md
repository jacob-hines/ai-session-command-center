# How to use it

Version 1.1, 25 December 2026. The minutes are estimates.

**On this page:** [Install](#1-install-5-minutes) · [First check](#2-first-check-5-minutes) · [The board](#3-the-board) · [Notes and pages](#4-notes-pages-and-the-library) · [Diagrams](#5-diagrams) · [Settings](#6-settings) · [**Keyboard shortcuts**](#7-keyboard-shortcuts) · [Update](#8-update-3-minutes) · [Remove](#9-remove-1-minute) · [What it keeps](#10-what-it-keeps) · [**Widgets**](#11-widgets) · [**GitHub**](#12-github-actions-on-the-board) · [Sounds of your own](#13-sounds-of-your-own)

**In a hurry?** Press **?** at the top right of the Command Center, or the `?` key. It says how to do each thing, and you can search it.

## 1. Install (5 minutes)

1. Open the [download page](../../../releases/latest) and click **`ai-session-command-center-1.1.zip`**.
2. Double-click the file you downloaded. You get a folder named **`ai-session-command-center`**.
3. Move it somewhere permanent, such as Documents. Chrome runs the extension from there, so don't delete it.
4. In Chrome, type `chrome://extensions` in the address bar and press Enter.
5. Turn on **Developer mode**, top right.
6. Click **Load unpacked**, top left, and choose the folder.
7. Click the puzzle-piece icon in Chrome's toolbar, then the pin beside **AI Session Command Center**.
8. Reload every Claude, ChatGPT and Gemini tab that was already open. Until you do, it isn't on the board.

Click the pinned icon to open it.

**Tip: make it your first tab.** Drag the Command Center's tab to the far left of the window. Command-1 on a Mac, or Ctrl-1 on Windows, then brings you back to it from any other tab. To keep it there, right-click the tab and choose **Pin**. [More shortcuts](#7-keyboard-shortcuts)

**Check its access:** press **Details** on its card. Chrome should name only claude.ai, chatgpt.com, gemini.google.com and enterprise.gemini.google.com, and permission to show notifications. Its standard wording is "read and change your data", because the extension watches those pages for "working" and "finished". If you switched on GitHub, github.com is there as well, and "read the icons of the websites you visit" if you allowed that for widgets. If it names any other site, stop and remove it.

## 2. First check (5 minutes)

It has been tried on real Claude, ChatGPT and Gemini chats. AI sites change their pages, and accounts can differ, so check it on yours. For each AI you use:

1. Open a chat. Its card should appear on the board, with the chat's name.
2. Send a message. The card should move to **Working**.
3. Wait for the reply. The card should move to **Finished** a few seconds after it ends.

If a chat isn't on the board, reload its tab first. If a step still fails, [report it](../CONTRIBUTING.md) and say which site and which step.

## 3. The board

Cards move by themselves. A card has the color of its AI, and one that needs you has a bright outline. Press the bell to mute it. You can also drag a card to another column. Point at any icon to see what it does.

**A chat isn't on the board?** Reload its tab. That is needed once for every AI tab that was open when you installed or updated the extension.

**Names.** A card shows the name the AI's site gives the chat. It changes when you rename the chat there, or open another chat in that tab. If it doesn't, reload the tab.

**Name (temp)** is a box for a few words of your own, such as "for Ana". It is temporary:

- Each chat has its own. Open another chat in the same tab and the box shows that chat's words. Go back, and yours are there again.
- It isn't saved. Quitting Chrome or updating the extension clears it, and mute with it. For anything you want to keep, use a note.

**Go to chat** shows the chat beside the Command Center, in the right half of the window. It is your own tab, so you can scroll, copy and reply as usual.

- **The open chat's card is filled with its AI's color**, so you can see at a glance which one it is.
- **To close it, press Close chat** on the card or in the message that appears. The chat goes back to being an ordinary tab, and its card stays. Or click an empty part of the board and press **Escape**. If you last clicked in the chat, the key goes to the chat's site instead.
- **Full tab**, next to **Close chat**, gives the chat a tab to itself and the board its full width. To always open chats that way, go to **Settings**, then **Opening a chat**.
- **Don't use Chrome's own small ×** at the bottom right of the chat. It closes the whole tab, and the card leaves the board, because the board shows only open tabs. If it happens, press **Reopen** in the message at the bottom of the page. It stays for 5 seconds. The page loads again, so anything you typed but didn't send may be lost.
- **ChatGPT can jump to another place in the chat** when you open or close a file preview. That comes from ChatGPT's own page. The extension never scrolls a chat.
- **Don't show this again** switches the message about closing off. **Settings** brings it back.
- Press **Go to chat** on another card to swap the chat.
- Drag the line between the two halves to change their width.
- The page has its own arrangement while a chat is open, so your full-width one stays as it was. The board fills the width there, also when you open the library or move the line. If only one column has cards, they lie side by side.
- This needs Chrome 155 or later. An older Chrome switches to the chat's tab instead.

**Paste to MD** makes a file from text you copied:

1. Copy the text. The copy button under an AI's reply usually keeps headings and lists.
2. On the chat's card, press the document icon with a plus, **Create new MD file**. The box **Paste to MD** opens at the bottom of the page. If it is already open, click in it. Then paste.
3. Press **Download**, or Shift + Enter. Enter alone makes a new line. The file is in your Downloads folder.

Its name is `pasted-`, the chat's name, and the date and time: `pasted-Import job 2026-12-24T08-15-30Z.md`. The time is universal time (UTC), which is what the Z means, so files sort correctly wherever you are.

The text isn't kept in the extension.

## 4. Notes, pages and the library

**Pages** are the tabs along the top. The **+** after them makes a new one, and asks for a name and what to put on it. Double-click a tab to rename or delete it. Drag tabs to reorder them.

The buttons above the page show only icons. Point at one to see its name. From left to right:

| Button | What it does |
|---|---|
| **Kanban board** | Adds the board to this page, or brings it into view |
| **Paste a diagram** | Paste on the left, see it drawn on the right, then **Save and open** |
| **New note** | A text box that saves itself to the library |
| **New sticky note** | A quick note on this page |
| **New widget** | A tile that opens a website. See [Widgets](#11-widgets) |
| **Tidy up**, far right | Lines up the windows in rows |
| **Rename or delete this page**, far right | Also when you double-click the page's tab |

**Windows.** Drag the header to move, drag any corner to resize. Past the bottom or right edge of the screen, the page scrolls along and grows. The further past the edge, the faster it goes. Pull back to stop. A note, diagram, prompt or sticky note opens next time at the size it had last. Beside a chat it has a size of its own.

**View** shows a window formatted, **Edit** is for writing. A new note or prompt opens in **Edit**. After that, each one opens the way you last had it. A diagram always opens in **View**.

- **×** takes it off the page. It stays in the library.
- **Escape** does the same for the selected window: the one with an outline, which you last clicked or typed in. A message offers **Reopen** for 5 seconds.
- The bin deletes it for good, from the library too. It asks first. To delete a sticky note, use **…** beside it in the library.
- **A link** in a note or diagram shows its full address when you click it, and asks before it opens.

**Writing in Markdown.** In **Edit** the signs stay where you type them, and the words take their shape at once:

| Type | To get |
|---|---|
| `#`, `##` or `###`, then a space | A heading, from large to small |
| `-` or `1.`, then a space | A list. Enter adds the next line, and Enter on an empty one ends the list |
| `[]`, then a space | A box to tick |
| `**words**` | Bold |
| `*words*`, `~~words~~`, `` `words` `` | Slanted, struck out, code |
| `>`, then a space | A quote |

What is saved is plain text with these signs, so it works in any other Markdown app. A very long text, of more than 60,000 characters, is shown as plain text in Edit.

**Checklists** work in notes and sticky notes. Type `[]` and a space, or select some lines and press the checklist icon at the top of the window. Click a box to tick it, in Edit and in View, or press Command-Enter (Ctrl-Enter on Windows) on its line. Backspace right behind a box takes it away.

**The library** is on the left, with four tabs: **Notes**, **Diagrams**, **Prompts** and **Sticky notes**.

- Click a **prompt** to copy its text. Then paste it into any chat.
- Click a **note**, **diagram** or **sticky note** to open it on the page.
- Drag anything to where you want it on the page.
- **The pencil** opens a note, diagram or prompt in **Edit**. Change its name there too, at the top of its window.
- The icons at the bottom make something new, make a folder, or add text files from your computer (up to 2 MB each).
- Drag things into folders, or up and down to order them.
- **The star** makes something a favorite, and it then comes first in its list. Point at a name to see it. Folders have one too.
- **The button beside the search box** sorts all four tabs: your own order, by date changed or by date created, newest or oldest first. There you can also stop favorites from coming first. Sorted by date, things can't be dragged up and down, only into folders. Folders always keep your own order.
- The arrow beside a name downloads it as an MD file.
- **…** beside a folder or a sticky note: rename or delete.

## 5. Diagrams

It draws **Mermaid** (flowcharts, sequence, state, data, class, Gantt, mind map, timeline and more), **drawings made of characters**, **SVG code**, and whole AI answers that contain any of these.

- **What you save with Paste a diagram is under Diagrams** in the library. If there is no diagram in the text, it goes to **Notes**, and a message says so.
- **−** and **+** zoom, **Fit** fits it to the window, and dragging moves it around, until half the window is empty.
- **The drawing grows and shrinks with its window**, also after you zoomed or moved it.
- **"Drawn with small corrections"** means the code had a mistake that would normally stop it, such as brackets without quotes. Your saved text isn't changed.
- **"This diagram couldn't be drawn"** comes with a reason. Give that reason to the AI that made it and ask for a corrected version.
- PlantUML, Graphviz and D2 can't be drawn. Ask the AI for "a Mermaid version".
- A text of more than 400,000 characters is saved as a note and isn't checked for diagrams.

## 6. Settings

**Settings**, top right, holds alerts, quiet hours (on from 23:00 to 08:00 to begin with), reminders, GitHub, widgets, how chats open, sounds, theme, colors, your logo, shortcuts and backup. The row of names at the top jumps to each part.

**Sharing your screen?** Switch off **Show desktop notifications** first, or tick **Hide names in desktop notifications**. The board itself still shows names, so switch to another tab too.

**Backup.** Press **Download backup** once a week, and before every update. Everything exists only in this Chrome profile. The file isn't encrypted and holds all your notes and the addresses of your widgets, so keep it somewhere private and delete old ones. Your own sounds aren't in it.

## 7. Keyboard shortcuts

Make the Command Center the **first tab** in the window, or the first two don't work. The same list is in **Help** and **Settings**: click a row there to read more.

| Mac | Windows | What it does | Good to know |
|---|---|---|---|
| `⌘ 1` | `Ctrl 1` | Go to the board | From any tab |
| `⌘ 2` | `Ctrl 2` | Go to the chat beside the board | The cursor goes back to the chat, so you can reply |
| `⌘ 1`, then `Esc` | `Ctrl 1`, then `Esc` | Close the chat, keep its card | Or click an empty part of the board, then `Esc` |
| `Esc` | `Esc` | Close the selected note, prompt, diagram or sticky note | It stays in the library. **Reopen** shows for 5 seconds |
| `Shift Enter` | `Shift Enter` | Download what you pasted | In the **Paste to MD** box. `Enter` alone is a new line |
| `⌘ Enter` | `Ctrl Enter` | Tick or untick a line | While you write, on a line with a box |
| `/` | `/` | Search the library | Not while you are typing somewhere |
| `?` | `?` | Open Help | Not while you are typing somewhere |
| `← ↑ ↓ →` | `← ↑ ↓ →` | Move a window | Click its top bar first. With `Shift` they change its size |

**What Escape closes, one press at a time:**

1. A pop-up or **Settings**, if one is open.
2. The selected note, prompt, diagram or sticky note.
3. The chat, GitHub page or widget beside the board. Its tab stays, and so does its card.

With none of these, it does nothing. While the cursor is in the chat, Escape goes to the chat's own site. Press `⌘ 1` or `Ctrl 1` first.

**A quick way to work:** press **Go to chat**, reply, `⌘ 1`, `Esc`. You are back on the full board.

## 8. Update (3 minutes)

1. Press **Settings**, then **Download backup**. It is only a safety copy: an update keeps your notes.
2. Download the new version from the [download page](../../../releases/latest) and double-click it.
3. Replace your old **`ai-session-command-center`** folder with the new one, in the same place.
4. On `chrome://extensions`, press the round arrow on the extension's card, and check that the version is the new one.
5. Reload every open AI tab once. Until you do, it isn't on the board.

**Don't press Remove to update.** It deletes everything the extension saved.

**From 1.0 to 1.1:** everything is kept and nothing needs to be set up. Version 1.0 can't read what 1.1 saves. If you might want to go back, keep the backup from step 1: version 1.0 can restore that one.

**"Your notes are safe, but this version can't read them"** means you went back to an older version. Put the newer folder back and press the round arrow again.

## 9. Remove (1 minute)

Download a backup if you want to keep your notes. On `chrome://extensions`, press **Remove**.

## 10. What it keeps

| What | Where | How long |
|---|---|---|
| Notes, diagrams, prompts, sticky notes, pages, widgets with their addresses and icons, settings, colors, logo, your sounds | This Chrome profile, on your computer | Until you delete them, or remove the extension |
| Which chats and GitHub pages are open, what you typed in **Name (temp)**, which chats are muted, which tab a widget opened | Chrome's memory | Until Chrome closes or the extension is updated |

What it keeps is not encrypted. Anyone using your unlocked computer and Chrome profile can read it. Keep passwords, client details and other sensitive information out of it. Your computer's own disk encryption covers a lost or stolen one: FileVault on a Mac, BitLocker or Device encryption on Windows. [More on security](../SECURITY.md)

## 11. Widgets

A widget is a tile that opens a website you choose, such as a dashboard you check often.

**Make one (1 minute):**

1. Press **New widget**, the last of the five icons on the left above the page.
2. Type the address. `dash.example.com` is enough. Only addresses that start with `https://` work.
3. Give it a name, or leave that empty: it is then named after the site.
4. Leave **Show the site's own icon** ticked if you like. Chrome then asks once whether the extension may "read the icons of the websites you visit". If you say no, the tile shows a letter. The icon appears after you have opened the site once.
5. Choose **On this page** or **In the top row**, and press **Add widget**.

**Use it:**

- **Click it** to open the site beside the page. Click again, or press **Escape** on this side, to close it. Its tab stays open, and the next click uses the same tab. To open widgets in a full tab instead, go to **Settings**, then **Widgets**.
- **The page icon** on it opens **Paste to MD**. **Save** makes a note in the library, and **Download** makes a file. **The diagram icon** opens **Paste a diagram**.
- **The folder.** The first time you press either icon, it asks which library folder these things should go into. Tick **Don't ask again for this widget** and it uses that folder from then on. The pencil changes it.
- **Move it to the top row** by dragging it up onto the pages' row. There it is on every page. The small arrow beside its name, or a right-click, has the rest. Drag it down onto a page to put it there.
- **The pencil** changes its name, address, icon and folder, or removes it.

The site is an ordinary tab with your own sign-in. The extension opens it, but Chrome doesn't tell it what is on the page or where you go from there.

**Don't put a key or password in the address.** Addresses are saved unencrypted and are in your backups. If an address looks as if it holds a key, you get a warning.

## 12. GitHub Actions on the board

**Switch it on (1 minute):** press **Settings**, then **GitHub**, and tick **Show GitHub tabs on the board**. Chrome asks whether the extension may "read and change your data on github.com". Press **Allow**. The extension looks only at each GitHub tab's address, title and icon.

| The tab shows | Its card is in |
|---|---|
| The page of an Action run that is going (orange) | **Working** |
| A run that passed (green) | **Finished** |
| A run that failed (red) | **Needs you** |
| Any other GitHub page | **Idle** |

- **Leave the run's tab open.** The card follows the icon GitHub gives that tab, also while you are somewhere else. If Chrome put the tab to sleep to save memory, it can't change until you open it.
- **You get a sound and a pop-up when a run ends while its page is open.** A run that had already ended when you opened it is quiet. The two sounds are in **Settings**, under **Sounds**.
- **Too many cards?** Choose **Only Action runs** in the same place.
- **"No result yet"** on a run's card means GitHub shows an icon the extension doesn't know. If the run has ended, point at those words, and [report](../CONTRIBUTING.md) the name you see. It is a one-line fix.
- Checks on a pull request also color that tab's icon. Those tabs stay in **Idle**.
- **Switching it off** gives the permission back to Chrome.

**First check (2 minutes, plus the run):** open a run that is going. Its card should be in **Working**. Go to another tab and wait: the card should move by itself when the run ends.

## 13. Sounds of your own

**Settings**, then **Sounds**, then **Add your own sound** takes an audio file of up to 3 MB, such as an MP3. It stays in your own Chrome and isn't in backups.

**May you use a sound from the internet?** Look at the license on that sound's own page, not at the site's front page. For your own Chrome, most free licenses are fine. Putting the file in a public project, or giving it to others, is a different matter: many free sound sites forbid passing on the bare file. A sound marked **CC0** may be used and passed on without credit. **CC BY** needs the maker's name. If there is no license, don't use it. This is not legal advice.
