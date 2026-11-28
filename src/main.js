import "./app.css";
import "./setup.js";
import { contentBlocks, contentModules, DocumentHistory, emptyNote } from "./document.js";
import { formatForFile, formats } from "./formats.js";
import { importDocument, pickDocument, saveDocument } from "./local-files.js";
import { showPaper } from "./presentation.js";

const byId = id => document.getElementById(id);
const workspace = byId("workspace");
const notice = byId("notice");
const viewButtons = [...document.querySelectorAll("[data-view]")];
const moduleTools = byId("module-tools");
const saveOptions = byId("save-options");
const importButton = byId("import-file");
const editors = new Map();

importButton.hidden = typeof window.showOpenFilePicker !== "function";

let history = new DocumentHistory(emptyNote(), true);
let currentView = "edit";
let activeId;
let source = null;
let destination;
let busy = false;

function sourceBlocks() {
  return contentBlocks(history.current.root).filter(block => contentModules.get(block.type)?.readSource);
}

function report(message = "", error = false) {
  notice.textContent = message;
  notice.dataset.error = error;
}

function hasDraft() {
  return source !== null && source.field.value !== source.original;
}

function updateStatus() {
  byId("document-title").textContent = history.current.title;
  byId("file-state").textContent = [
    destination?.filename ?? "No file selected",
    history.dirty ? "Unsaved changes" : destination ? "Saved" : "",
    hasDraft() ? "Unapplied source" : "",
  ].filter(Boolean).join(" · ");
  byId("undo").disabled = !history.canUndo || hasDraft();
  byId("redo").disabled = !history.canRedo || hasDraft();
  for (const id of ["open", "import-file", "save", "save-as"]) byId(id).disabled = busy;
}

function activate(id) {
  activeId = id;
  const controls = editors.get(id)?.controls ?? [];
  moduleTools.replaceChildren(...controls.map(control => {
    const button = document.createElement("button");
    button.textContent = control.label;
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", control.run);
    return button;
  }));
}

function commitBlock(id, module, markdown, typing = false) {
  try {
    history.commit(data => {
      const block = contentBlocks(data.root).find(candidate => candidate.id === id);
      module.writeSource(block.data, markdown);
    }, typing ? id : undefined);
    report();
    updateStatus();
    return true;
  } catch (error) {
    report(error.message, true);
    return false;
  }
}

function stepHistory(direction) {
  if (hasDraft() || !history[direction]()) return;
  if (currentView === "edit") {
    for (const block of contentBlocks(history.current.root)) editors.get(block.id)?.sync(block.data);
  } else {
    renderView();
  }
  report(direction === "undo" ? "Undid last change." : "Redid last change.");
  updateStatus();
}

function renderView() {
  source = null;
  for (const editor of editors.values()) editor.destroy();
  editors.clear();
  history.endTyping();
  for (const button of viewButtons) button.setAttribute("aria-current", button.dataset.view === currentView);
  byId("command-bar").hidden = currentView === "preview";
  activate(activeId);

  if (currentView === "source") {
    renderSource();
  } else if (currentView === "preview") {
    showPaper(workspace, history.current);
  } else {
    showPaper(workspace, history.current, (host, block, module) => {
      const editor = module.mountEditor(host, block.data, {
        commit: (markdown, typing) => commitBlock(block.id, module, markdown, typing),
        activate: () => { if (activeId !== block.id) activate(block.id); },
        undo: () => stepHistory("undo"),
        redo: () => stepHistory("redo"),
        endTyping: () => history.endTyping(),
      });
      editors.set(block.id, editor);
    });
    activate(editors.has(activeId) ? activeId : editors.keys().next().value);
  }
  updateStatus();
}

function renderSource() {
  const blocks = sourceBlocks();
  const block = blocks.find(candidate => candidate.id === activeId) ?? blocks[0];
  if (!block) {
    const message = document.createElement("p");
    message.textContent = "This document has no editable source blocks.";
    workspace.replaceChildren(message);
    return;
  }
  activeId = block.id;
  const module = contentModules.get(block.type);
  const panel = document.createElement("section");
  panel.className = "source-panel";
  panel.innerHTML = '<label for="source-block">Block</label><select id="source-block"></select>'
    + '<label for="block-source"></label><textarea id="block-source" spellcheck="false"></textarea>'
    + '<div class="source-actions"><button>Apply</button><button>Discard</button></div>';

  const selection = panel.querySelector("select");
  for (const [index, candidate] of blocks.entries()) {
    const candidateModule = contentModules.get(candidate.type);
    const firstLine = candidateModule.readSource(candidate.data).split("\n", 1)[0];
    selection.add(new Option((index + 1) + " · " + (firstLine.slice(0, 56) || candidateModule.sourceLabel),
      candidate.id, false, candidate.id === activeId));
  }
  selection.hidden = blocks.length < 2;
  panel.querySelector('label[for="source-block"]').hidden = selection.hidden;
  selection.addEventListener("change", () => {
    if (!discardDraft()) {
      selection.value = activeId;
      return;
    }
    activeId = selection.value;
    renderView();
    byId("source-block").focus();
  });

  const field = panel.querySelector("textarea");
  panel.querySelector('label[for="block-source"]').textContent = module.sourceLabel;
  const [apply, discard] = panel.querySelectorAll("button");
  field.value = module.readSource(block.data);
  source = { field, original: field.value };

  function refreshDraft() {
    apply.disabled = discard.disabled = !hasDraft();
    updateStatus();
  }
  field.addEventListener("input", refreshDraft);
  apply.addEventListener("click", () => {
    if (!commitBlock(block.id, module, field.value)) return;
    source.original = field.value;
    report("Source applied.");
    refreshDraft();
  });
  discard.addEventListener("click", () => {
    field.value = source.original;
    report("Source draft discarded.");
    refreshDraft();
    field.focus();
  });
  workspace.replaceChildren(panel);
  refreshDraft();
}

function discardDraft() {
  return !hasDraft() || window.confirm("Discard the unapplied source changes?");
}

async function fileOperation(operation, action) {
  if (busy) return;
  busy = true;
  updateStatus();
  try {
    await action();
  } catch (error) {
    if (error.name === "AbortError") report(operation + " canceled.");
    else report(operation + " failed. " + error.message, true);
  } finally {
    busy = false;
    updateStatus();
  }
}

function open(pick) {
  return fileOperation("Open", async () => {
    let result;
    try {
      result = await pick();
    } catch (error) {
      if (pick === pickDocument && !importButton.hidden
          && ["NotAllowedError", "SecurityError"].includes(error.name)) {
        report("The browser blocked Open. Choose Import file… and select the note again.", true);
        return;
      }
      throw error;
    }
    if (!result?.file) {
      report("Open canceled.");
      return;
    }
    const { handle, file } = result;
    const format = formatForFile(file.name);
    const data = format.decode(await file.text());
    if ((history.dirty || hasDraft()) && !window.confirm("Discard your unsaved changes and open this file?")) {
      report("Open canceled.");
      return;
    }
    history = new DocumentHistory(data, true);
    destination = { handle, filename: file.name, format };
    currentView = "edit";
    activeId = undefined;
    workspace.scrollTo(0, 0);
    renderView();
    report("Opened " + file.name + ".");
  });
}

function save(formatName) {
  if (hasDraft()) {
    report("Apply or discard the source draft before saving.", true);
    return;
  }
  return fileOperation("Save", async () => {
    history.endTyping();
    const snapshot = history.current;
    const format = formats.get(formatName) ?? destination?.format ?? formats.get("html");
    const stem = snapshot.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim().replace(/[. ]+$/, "") || "note";
    const filename = (!formatName && destination?.filename) || stem + format.extension;
    const saved = await saveDocument(snapshot, {
      handle: formatName ? undefined : destination?.handle, format, filename,
    });
    if (saved) {
      destination = saved;
      history.markSaved(snapshot);
      report("Saved " + saved.filename + ".");
    } else {
      report("Requested a download of " + filename + ".");
    }
  });
}

byId("open").addEventListener("click", () => open(pickDocument));
importButton.addEventListener("click", () => open(importDocument));
byId("save").addEventListener("click", () => save());
byId("save-as").addEventListener("click", () => {
  saveOptions.returnValue = "";
  saveOptions.showModal();
});
saveOptions.addEventListener("close", () => {
  if (!formats.has(saveOptions.returnValue)) {
    report("Save canceled.");
  }
});
for (const button of saveOptions.querySelectorAll("button")) {
  button.addEventListener("click", event => {
    if (!formats.has(button.value)) return;
    event.preventDefault();
    saveOptions.close(button.value);
    save(button.value);
  });
}
byId("undo").addEventListener("click", () => stepHistory("undo"));
byId("redo").addEventListener("click", () => stepHistory("redo"));

for (const button of viewButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.view === currentView || !discardDraft()) return;
    currentView = button.dataset.view;
    workspace.scrollTo(0, 0);
    renderView();
    report();
  });
}

document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing || !(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "s" && !saveOptions.open) {
    event.preventDefault();
    save();
  } else if ((key === "z" || key === "y") && event.target.tagName !== "TEXTAREA" && !saveOptions.open) {
    event.preventDefault();
    stepHistory(key === "y" || event.shiftKey ? "redo" : "undo");
  }
});
window.addEventListener("beforeunload", event => {
  if (!history.dirty && !hasDraft()) return;
  event.preventDefault();
});

renderView();
