<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/banner-light.png">
  <img src="docs/images/banner-dark.png" alt="AI Session Command Center: see which AI chat is working, which is done, and which is waiting for you.">
</picture>

<br>

A free Chrome extension for people who keep several AI chats open at once. It puts them all on one board, next to your notes and diagrams, so you always know which one needs you. Works with **Claude**, **ChatGPT** and **Gemini**, and has been tried on real chats in all three.

### [⬇ Download version 1.0](../../releases/latest)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/desk-light.png">
  <img src="docs/images/desk-dark.png" alt="The Command Center: a board with five AI chats in the columns Needs you, Finished, Working and Idle, above a diagram, a checklist and two sticky notes. Example data.">
</picture>

## What it does

- 📋 **A live board.** Each chat is a card. It moves by itself when the AI starts, finishes, or asks for your OK.
- 🔔 **Alerts.** A sound and a pop-up when a chat needs you, with quiet hours and reminders.
- ↔️ **Go to chat.** Opens the real chat beside the board, in Chrome's own split view, or in a full tab if you prefer. The open chat's card lights up.
- 📐 **Diagrams.** Paste a diagram from an AI chat and see it drawn. Common mistakes are corrected for you.
- 🗒️ **Notes and sticky notes.** On pages you arrange yourself, in folders, saved as you type.
- 💬 **Prompts you reuse.** Click one to copy its text, then paste it into any chat.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/images/diagram-light.png">
  <img src="docs/images/diagram-dark.png" width="720" alt="Pasted diagram code on the left, the finished drawing on the right, with a message that three labels were corrected.">
</picture>

## Install (5 minutes)

You need Google Chrome on a computer. Showing a chat beside the board needs Chrome 155 or later. No account, no sign-up.

1. Open the **[download page](../../releases/latest)** and click **`ai-session-command-center-1.0.zip`**.
2. Double-click the file you downloaded. Move the folder **`ai-session-command-center`** somewhere it can stay, such as Documents.
3. In Chrome, type `chrome://extensions` in the address bar and press Enter.
4. Turn on **Developer mode**, top right.
5. Click **Load unpacked**, top left, and choose the folder from step 2.
6. Click the puzzle-piece icon in the toolbar, then the pin beside **AI Session Command Center**.
7. Reload every AI tab you already had open. Until you do, it isn't on the board. The same goes after an update.

Click the pinned icon to start. **[How to use it →](docs/HOW-TO-USE.md)**

## Shortcuts

Make the Command Center the first tab in the window: drag it to the far left. Then:

| Mac | Windows | What it does |
|---|---|---|
| `⌘ 1` | `Ctrl 1` | Go to the board, from any tab |
| `⌘ 2` | `Ctrl 2` | Go to the chat beside the board |
| `⌘ 1`, then `Esc` | `Ctrl 1`, then `Esc` | Close the chat, keep its card |
| `Esc` | `Esc` | Close the selected note, prompt, diagram or sticky note |

**[All shortcuts →](docs/HOW-TO-USE.md#7-keyboard-shortcuts)** They are also in **Settings**.

## What it can and can't see

| It does | It doesn't |
|---|---|
| Watch AI chats on claude.ai, chatgpt.com, gemini.google.com and enterprise.gemini.google.com (Gemini for business accounts) | Touch any other site |
| Note whether a chat is working, waiting or finished, with its name and address | Read your messages or files |
| Save your notes on your own computer | Send anything to a server, or track you |
| Copy a prompt when you click it | Read what you copied elsewhere |

Chrome will say it can "read and change your data" on those four sites. That is Chrome's standard wording for any extension that looks at a page. **[Security: what was tested, and what wasn't →](SECURITY.md)**

## Before you use it

> [!IMPORTANT]
> - **It comes as is, with no warranty.** You use it at your own risk. The [license](LICENSE) has the full terms.
> - **Don't keep passwords, client details or other sensitive information in it.** What it saves is not encrypted.
> - **It is not made, endorsed or sponsored by Anthropic, OpenAI or Google.** Claude, ChatGPT, Codex, Gemini and Chrome are their owners' trademarks, named here only to say what it works with.
> - **It was built with AI tools.** The changes, review and tests for version 1.0 were done with Claude Opus 5.6. No independent person has audited the code.
> - It isn't professional advice or a professional service of any kind.

## More

[How to use it](docs/HOW-TO-USE.md) · [Report a problem](CONTRIBUTING.md) · [Security](SECURITY.md) · [What changed](CHANGELOG.md) · [How it works, for developers](docs/HOW-IT-WORKS.md)

<sub>© 2026 Orderly Bookkeeping, LLC. Free to use, change and share under the [MIT license](LICENSE). It includes [other people's open-source work](THIRD-PARTY-NOTICES.md).</sub>
