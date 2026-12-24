/**
 * viewer/lock.js: closes a gap in the locked viewer. It must be the first script in viewer.html, before other people's code.
 *
 * The viewer's policy blocks ordinary requests, but Chrome doesn't apply it to WebRTC, the part of a browser that makes
 * video calls. Code that had taken over the viewer could use it to send out the text on screen. So it is switched off here,
 * for good: the names can't be given back. A frame inside the viewer has its own address and can't be reached from it.
 */
for (const name of Object.getOwnPropertyNames(globalThis)) if (/^(?:webkit)?RTC/.test(name)) Object.defineProperty(globalThis, name, { value: undefined, writable: false, configurable: false });
