/** offscreen.js: an invisible page. A background worker can't play sound, so this one does. */
import { play } from "./lib/sounds.js";
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || msg?.type !== "PLAY") return;
  play(msg.sound, msg.volume).catch(() => {});
  reply({ ok: true });
});
