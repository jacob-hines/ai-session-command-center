/**
 * dashboard/access.js: the two permissions that are off until you press a button. Chrome asks you itself, and the extension
 * works without them. Chrome only shows its question right after a click, so ask() must be the first thing a button does.
 *
 *   GITHUB   lets the extension see the address, title and icon of GitHub tabs. No code runs in those pages
 *   ICONS    lets it read website icons that Chrome already has on this computer, for your widgets
 */
export const GITHUB = { origins: ["https://github.com/*"] }, ICONS = { permissions: ["favicon"] };
export const has = (what) => chrome.permissions.contains(what).catch(() => false);
export const ask = (what) => chrome.permissions.request(what).catch(() => false);
export const giveUp = (what) => chrome.permissions.remove(what).catch(() => false);
