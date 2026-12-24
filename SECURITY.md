# Security

Version 1.0, 24 December 2026.

## Report a security problem

**Please don't open a public issue.** Use GitHub's **[private form](../../security/advisories/new)** instead. You can also get there from the **Security and quality** tab of this repository: press **Report a vulnerability**. Only the maintainer sees it.

Say what you did, what happened, and which version you used. Don't include private chats or backup files. This is maintained in spare time, so there is no promised response time.

**Supported:** the newest version only as of the date above.

## What it can reach

| Access | Why |
|---|---|
| Pages on claude.ai, chatgpt.com, gemini.google.com and enterprise.gemini.google.com | To notice "working", "finished" and "needs your OK". It reports that word with the chat's name and address |
| `storage` | To save your notes and settings on your computer |
| `notifications` and `offscreen` | To show an alert and play its sound |
| `alarms` | To remind you, and to check once a minute that the chats are still open |

It has no access to any other site, your passwords or cookies, or your files, except those you add yourself.

**Your clipboard:** it can't read what you copied. It writes to the clipboard in one case only: when you click a prompt in the library, it copies that prompt's text.

## How it is protected

- **Nothing is sent.** The extension contains no code that contacts a server.
- **The dashboard is locked down.** Chrome blocks it from connecting to servers, loading outside code, or turning text into HTML.
- **Pasted text is treated as hostile.** Notes and diagrams are drawn in a separate, locked frame that can't reach your saved notes, the extension or the AI sites.
- **Links ask first.** In notes and diagrams, a click shows you the full address before anything opens. No real link is left there for Chrome to open by itself, for example with the mouse wheel. Pictures from the internet aren't loaded.
- **Orders are checked.** A script inside an AI page can only report a chat's status. Websites and other extensions can't talk to this one.
- **It only watches chat pages.** It never types, clicks or scrolls in them, and it doesn't read your messages. The chat's name is the tab's title. On Claude Code, where every tab has the same title, it is the session's name at the top of the page. That is how the code is written, not something Chrome enforces. Anyone can check it: it is one short file, [`status.js`](extension/content/status.js).

## What was tested

On 24 December 2026. The automatic checks ran in Google Chrome for Testing 159 on Linux, in a throwaway profile, with invented data and stand-in copies of the AI sites.

| Tested                                                                                                 | How                                                                             | Result                                                                                                                      |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| The board, alerts, a chat beside the board, diagrams, notes, pages, library, shortcuts, colors, backup | 295 automatic checks, in `tests/`. The rows marked "Automatic" are part of them | All pass                                                                                                                    |
| Real, signed-in Claude, ChatGPT and Gemini chats                                                       | By the maintainer, by hand, on a Mac, with an earlier build of 1.0              | Confirmed working                                                                                                           |
| The name of a Claude Code session on its card                                                          | On a stand-in page only                                                         | Currently shows Claude Code for all Claude Code sessions                                                                    |
| Command-1 and Command-2                                                                                | By the maintainer, on a Mac                                                     | Confirmed working                                                                                                           |
| Planted scripts and pictures in diagrams and notes                                                     | Automatic                                                                       | None ran, and nothing was contacted                                                                                         |
| Links in notes and diagrams: a click, the mouse wheel, Ctrl, Shift and Enter                           | Automatic                                                                       | None opened without asking                                                                                                  |
| The drawing frame, assuming an attacker already controls it                                            | Automatic                                                                       | Could not reach notes, storage or the dashboard, send a request, or make a WebRTC call. One gap remains: see "Known limits" |
| An AI page's script, assuming it is taken over                                                         | Automatic                                                                       | Could not read notes or give orders                                                                                         |
| Files made to freeze or break the dashboard                                                            | Automatic                                                                       | No freeze, no failure                                                                                                       |
| Updating, going back to an older version, damaged backups                                              | Automatic                                                                       | Notes unchanged                                                                                                             |
| The two outside libraries                                                                              | Compared with the published originals, and `npm audit`                          | Identical. No known vulnerabilities that day                                                                                |
| Passwords, keys and hidden characters in the files                                                     | Automatic scan                                                                  | None found                                                                                                                  |

**Who did this:** the version 1.0 review, fixes and tests were done with Claude Opus 5.6, an AI model. It reviewed code that was itself built with AI tools, including its own changes. That is not an independent audit. Anthropic did not take part in, check or endorse this work.

## What was not tested

- **Your own signed-in chats.** The automatic tests never open the real AI sites, which can change their pages at any time, and accounts can differ. Section 2 of the [guide](docs/HOW-TO-USE.md) has a 5-minute check.
- **A Mac or Windows computer**, in the automatic tests.
- **Other browsers**, such as Edge, Brave or Arc.
- **The outside libraries' code, line by line.** They are large and compressed. That is why they run in the locked frame.
- **By an independent person or firm.** No one has audited it.

## Known limits

- **What you save isn't encrypted.** Anyone using your unlocked computer and Chrome profile can read it. Deleted text can linger in Chrome's own files. Backups are ordinary files with all your notes in them.
- **So don't keep passwords, client details or other sensitive information in it.**
- **Pop-ups can show a chat's name, and what you typed in Name (temp).** Before you share your screen, switch off **Show desktop notifications** in **Settings**. The board itself still shows them.
- **You install it by hand.** Chrome doesn't review it or update it for you, and whoever can change its folder can change what it does. Download it only from this repository.
- **A gap in the drawing frame.** If an attacker ever controlled that frame, Chrome would still let it look up web addresses, and the text on screen could be hidden in those addresses, a little at a time. No way was found for an extension to block this. An attacker would first need a serious fault in one of the two libraries, and none is known.
- **Newer libraries than usual.** Mermaid 13.0.0 was a week old and markdown-it 15.2.1 was new that day when they were added. From now on, a new release waits two weeks first, unless it fixes a security problem.

## No warranty

This page describes what was done. It is not a promise that the extension is free of faults. It is provided as is: see the [license](LICENSE). It is not made, endorsed or sponsored by Anthropic, OpenAI or Google.
