/**
 * lib/sounds.js: the chimes. Built-in ones are made on the spot by synth() below: there is no sound file, so there is nobody to credit.
 * Yours are kept in this Chrome profile's IndexedDB. Don't add a sound file to the project unless its own page says CC0.
 */
const DB = "ai-session-command-center";

export const BUILT_IN = [
  ["soft_chime", "Soft chime"], ["warm_bell", "Warm bell"], ["double_ping", "Double ping"], ["woodblock", "Woodblock"],
  ["sonar_pulse", "Gentle sonar"], ["rising_chord", "Rising chord"], ["bright_steps", "Bright steps"], ["low_fall", "Low fall"],
  ["glass_tap", "Glass tap"], ["soft_marimba", "Soft marimba"], ["none", "No sound"]
];

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open(DB, 2);
  r.onupgradeneeded = () => {
    const db = r.result;
    if (!db.objectStoreNames.contains("sounds")) db.createObjectStore("sounds", { keyPath: "id" });
  };
  r.onsuccess = () => ok(r.result);
  r.onerror = r.onblocked = () => no(r.error || new Error("Sound storage is busy"));
});
async function run(mode, work) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction("sounds", mode), req = work(tx.objectStore("sounds"));
      tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
export const listSounds = () => run("readonly", (s) => s.getAll());
export const saveSound = (sound) => run("readwrite", (s) => s.put(sound)); // { id, name, dataUrl }
export const deleteSound = (id) => run("readwrite", (s) => s.delete(id));

async function synth(soundId, volume) {
  const AudioCtx = globalThis.AudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const now = ctx.currentTime;
  const vol = Math.max(0.01, Math.min(1, typeof volume === "number" ? volume : 0.7)) * 0.28;

  function tone(freq, startOffset, duration, type, peakGain) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now + startOffset);
    gain.gain.setValueAtTime(0.0001, now + startOffset);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peakGain), now + startOffset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + startOffset);
    osc.stop(now + startOffset + duration + 0.02);
  }

  switch (soundId) {
    case "warm_bell":
      tone(523.25, 0, 0.75, "sine", vol);
      tone(1046.5, 0, 0.35, "triangle", vol * 0.35);
      break;
    case "double_ping":
      tone(659.25, 0, 0.22, "sine", vol);
      tone(880.0, 0.14, 0.38, "sine", vol * 1.05);
      break;
    case "woodblock":
      tone(760, 0, 0.08, "triangle", vol * 1.15);
      tone(510, 0.11, 0.09, "triangle", vol * 0.9);
      break;
    case "sonar_pulse":
      tone(440, 0, 0.55, "sine", vol * 0.85);
      tone(440, 0.32, 0.55, "sine", vol * 0.45);
      break;
    case "rising_chord":
      tone(440.0, 0, 0.45, "sine", vol * 0.8);
      tone(554.37, 0.07, 0.45, "sine", vol * 0.8);
      tone(659.25, 0.14, 0.55, "sine", vol * 0.9);
      break;
    case "bright_steps":
      tone(587.33, 0, 0.16, "triangle", vol * 0.8);
      tone(739.99, 0.1, 0.16, "triangle", vol * 0.8);
      tone(1174.66, 0.2, 0.5, "sine", vol * 0.9);
      break;
    case "low_fall":
      tone(392, 0, 0.3, "triangle", vol);
      tone(311.13, 0.2, 0.32, "triangle", vol);
      tone(233.08, 0.4, 0.6, "triangle", vol * 1.05);
      break;
    case "glass_tap":
      tone(1567.98, 0, 0.28, "sine", vol * 0.7);
      tone(2349.32, 0.01, 0.16, "sine", vol * 0.35);
      break;
    case "soft_marimba":
      tone(349.23, 0, 0.26, "sine", vol);
      tone(1396.91, 0, 0.07, "sine", vol * 0.35);
      tone(523.25, 0.15, 0.34, "sine", vol);
      tone(2093, 0.15, 0.07, "sine", vol * 0.35);
      break;
    case "soft_chime":
    default:
      tone(523.25, 0, 0.32, "sine", vol * 0.9);
      tone(659.25, 0.09, 0.34, "sine", vol * 0.9);
      tone(783.99, 0.18, 0.45, "sine", vol);
      break;
  }

  setTimeout(() => {
    try { ctx.close(); } catch (e) {}
  }, 1500);
}

export async function play(soundId, volume = 0.7) {
  if (!soundId || soundId === "none") return;
  if (soundId.startsWith("custom:")) {
    try {
      const mine = await run("readonly", (s) => s.get(soundId.slice(7)));
      if (mine?.dataUrl) { const a = new Audio(mine.dataUrl); a.volume = Math.min(1, Math.max(0, volume)); await a.play(); return; }
    } catch { /* play the built-in chime instead */ }
  }
  return synth(soundId, volume);
}
