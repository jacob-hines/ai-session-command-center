/**
 * lib/colors.js: turns the few colors you pick into the many the page needs, so shades always fit together.
 * A color that isn't picked stays as it is in theme.css.
 */
export const PICKS = [["bg", "Background", "--mat"], ["panel", "Panels", "--sheet"], ["ink", "Text", "--ink"], ["accent", "Accent", "--accent"], ["claude", "Claude", "--prov-claude"], ["chatgpt", "ChatGPT", "--prov-openai"], ["gemini", "Gemini", "--prov-gemini"], ["github", "GitHub", "--prov-github"]];

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
/** t of b in a: mix(a, b, 0) is a, mix(a, b, 1) is b */
export const mix = (a, b, t) => { const x = parts(a), y = parts(b); return hex(x.map((v, i) => v + (y[i] - v) * t)); };
const clear = (c, t) => `rgba(${parts(c).join(", ")}, ${t})`;
const light = (c) => { const [r, g, b] = parts(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** 1 is no difference, 21 is black on white. Text needs about 4.5. */
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const onTop = (c) => (contrast("#ffffff", c) >= contrast("#14120f", c) ? "#ffffff" : "#14120f");
/** The same color, moved just far enough towards black or white to be readable on `ground`. */
export function readable(c, ground, least = 4.5) { const to = onTop(ground); let out = c; for (let t = 0; contrast(out, ground) < least && t <= 1; t += 0.05) out = mix(c, to, t); return out; }

/**
 * picks: { bg, panel, ink, accent, claude, chatgpt, gemini, github }, each "#rrggbb" or "". usual: the same names, as in theme.css,
 * and `series`, the six diagram colors. Gives back { "--name": color } for what must change.
 */
export function shades(picks, usual, dark) {
  const c = { ...usual }; for (const k of Object.keys(picks)) if (picks[k]) c[k] = picks[k];
  const out = {};
  if (picks.bg || picks.panel || picks.ink) {
    const deep = mix(c.panel, c.bg, 0.7), step = (t) => mix(c.panel, c.ink, t);
    Object.assign(out, {
      "--mat": c.bg, "--bar": mix(c.bg, c.ink, 0.04), "--grid": clear(c.ink, 0.05), "--grid-strong": clear(c.ink, 0.1),
      "--sheet": c.panel, "--recessed": deep, "--press": step(0.09), "--rule": step(0.14), "--rule-strong": step(0.25), "--code": deep,
      "--ink": c.ink, "--soft": readable(mix(c.ink, c.panel, 0.36), c.panel), "--parked": readable(mix(c.ink, c.panel, 0.4), c.panel),
      "--diagram-bg": dark ? deep : c.panel, "--diagram-node": step(0.05), "--diagram-sub": step(0.02), "--diagram-node-border": step(0.3), "--diagram-ink": c.ink,
      "--diagram-tools-bg": c.panel, "--diagram-tools-border": step(0.16), "--diagram-tools-hover": step(0.09)
    });
    const away = onTop(c.ink); // the slices and bars that diagram text sits on
    c.series.forEach((s, i) => { let v = s; for (let t = 0; contrast(c.ink, v) < 4.5 && t <= 1; t += 0.05) v = mix(s, away, t); out[`--diagram-${i + 1}`] = v; });
  }
  if (picks.accent || picks.panel) {
    const words = readable(c.accent, c.panel);
    Object.assign(out, { "--accent": c.accent, "--accent-text": words, "--link": words, "--diagram-edge": words, "--accent-bg": clear(c.accent, 0.13) });
    if (picks.accent) Object.assign(out, { "--main": c.accent, "--main-ink": onTop(c.accent), "--main-hover": mix(c.accent, onTop(c.accent), 0.12) });
  }
  for (const [k, name] of [["claude", "claude"], ["chatgpt", "openai"], ["gemini", "gemini"], ["github", "github"]]) if (picks[k] || picks.panel) {
    const tile = mix(c.panel, c[k], 0.2);
    Object.assign(out, { [`--prov-${name}`]: c[k], [`--prov-${name}-text`]: readable(c[k], tile), [`--prov-${name}-tile`]: tile, [`--prov-${name}-on`]: onTop(c[k]) });
  }
  return out;
}
