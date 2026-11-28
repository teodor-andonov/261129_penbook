export const contentModules = new Map();
export const layouts = new Map();
export const views = new Map();

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function identifier(value) {
  return typeof value === "string" && value.trim() !== "";
}

export function validateDocument(document) {
  requireValue(record(document) && document.format === "penbook" && document.version === 1,
    "Expected a Penbook version 1 document.");
  requireValue(identifier(document.id) && identifier(document.title), "The document needs an ID and title.");
  requireValue(record(document.preset) && views.has(document.preset.view), "Unsupported document view.");
  requireValue(record(document.root) && document.root.kind === "container", "The root must be a container.");

  const seen = new Set();
  const pending = [{ block: document.root, depth: 0 }];
  while (pending.length) {
    const { block, depth } = pending.pop();
    requireValue(depth <= 64, "The composition exceeds 64 levels of nesting.");
    requireValue(record(block) && identifier(block.id), "Every block needs an ID.");
    requireValue(!seen.has(block.id), "Duplicate block ID: " + block.id + ".");
    seen.add(block.id);

    if (block.kind === "container") {
      const layout = layouts.get(block.layout);
      requireValue(layout, "Unsupported layout in block " + block.id + ".");
      requireValue(Array.isArray(block.children), "Container " + block.id + " needs a children array.");
      requireValue(block.width === undefined || (Number.isFinite(block.width) && block.width > 0),
        "Width in block " + block.id + " must be a positive number.");
      requireValue(!Object.hasOwn(block, "height"), "Block " + block.id + " must use automatic height.");
      layout.validate(block);
      for (const child of block.children) pending.push({ block: child, depth: depth + 1 });
      continue;
    }

    requireValue(block.kind === "content" && identifier(block.type) && record(block.data),
      "Invalid content block: " + block.id + ".");
    requireValue(!Object.hasOwn(block, "children"), "Content block " + block.id + " cannot own children.");
    contentModules.get(block.type)?.validate(block.data);
  }
  return document;
}

export function emptyNote() {
  return {
    format: "penbook", version: 1, id: crypto.randomUUID(), title: "Untitled note",
    preset: { view: "scroll" },
    root: {
      id: crypto.randomUUID(), kind: "container", layout: "vertical-flow", width: 680,
      children: [{
        id: crypto.randomUUID(), kind: "content", type: "markdown", data: { markdown: "" },
      }],
    },
  };
}

export function contentBlocks(block) {
  if (block.kind === "content") return [block];
  return block.children.flatMap(contentBlocks);
}

export class DocumentHistory {
  #past = [];
  #future = [];
  #lastTyping;
  #current;
  #saved;

  constructor(document, saved = false) {
    this.#current = validateDocument(document);
    if (saved) this.#saved = document;
  }

  get current() { return this.#current; }
  get dirty() { return this.#current !== this.#saved; }
  get canUndo() { return this.#past.length > 0; }
  get canRedo() { return this.#future.length > 0; }

  commit(change, typingBlock) {
    const next = structuredClone(this.#current);
    change(next);
    validateDocument(next);
    if (JSON.stringify(next) === JSON.stringify(this.#current)) return false;

    const now = performance.now();
    if (!typingBlock || typingBlock !== this.#lastTyping?.block || now - this.#lastTyping.time > 750) {
      this.#past.push(this.#current);
    }
    this.#lastTyping = typingBlock ? { block: typingBlock, time: now } : undefined;
    this.#future = [];
    this.#current = next;
    return true;
  }

  endTyping() { this.#lastTyping = undefined; }

  markSaved(snapshot) {
    this.#saved = snapshot;
    this.endTyping();
  }

  undo() {
    this.endTyping();
    if (!this.canUndo) return false;
    this.#future.push(this.#current);
    this.#current = this.#past.pop();
    return true;
  }

  redo() {
    this.endTyping();
    if (!this.canRedo) return false;
    this.#past.push(this.#current);
    this.#current = this.#future.pop();
    return true;
  }
}
