/** dashboard/kinds.js: the four sorts of things in the library, and which one something is. */
const { DiagramSource } = globalThis;

export const KINDS = {
  note: { name: "Notes", one: "note", icon: "note", add: "noteAdd", addLabel: "Create new note" },
  diagram: { name: "Diagrams", one: "diagram", icon: "diagram", add: "diagramAdd", addLabel: "Create new diagram" },
  prompt: { name: "Prompts", one: "prompt", icon: "prompt", add: "promptAdd", addLabel: "Create new prompt" },
  sticky: { name: "Sticky notes", one: "sticky note", icon: "sticky", add: "stickyAdd", addLabel: "Create new sticky note" }
};

const known = new Map(); // working this out reads the whole text, so the answer is kept until the text changes
/** A note and a diagram are saved as the same thing. What came in through Paste a diagram is a diagram. Of the rest, text that is one whole diagram counts as one, anything else as a note. */
export function kindOf(item) {
  if (item.kind !== "note") return item.kind;
  if (item.diagram) return "diagram";
  const hit = known.get(item.id);
  if (hit?.body === item.body) return hit.kind;
  let kind = "note"; try { if (DiagramSource.isWhole(item.body)) kind = "diagram"; } catch { /* it stays a note: one odd text must not stop the library */ }
  known.set(item.id, { body: item.body, kind });
  return kind;
}
/** The same question for part of a text, and just as safe to ask about anything. */
export const holdsDiagram = (text) => { try { return DiagramSource.hasDiagram(text); } catch { return false; } };
/** A sticky note has no title of its own until you give it one, so its first line stands in. */
export function titleOf(item) {
  const first = item.body.split("\n").map((l) => l.replace(/^[\s#>*-]+/, "").trim()).find(Boolean) || "";
  return item.title || (item.kind === "sticky" ? (first.length > 60 ? `${first.slice(0, 60)}…` : first) || "Empty sticky note" : "Untitled");
}
