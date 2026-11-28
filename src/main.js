import "./app.css";
import "./setup.js";
import { contentBlocks, contentModules, DocumentHistory, emptyNote, layouts } from "./document.js";
import { formatForFile, formats } from "./formats.js";
import { pickDocument, saveDocument } from "./local-files.js";
import { showPaper } from "./presentation.js";
import { changeStack, cloneBlock, createContainer, createContent, labelBlock, locate, reorderBlocks, transferBlocks } from "./blocks.js";
import { convertLayout, freePlacement, moveFreeBlock, sizeModes } from "./spatial.js";

const byId = id => document.getElementById(id);
const workspace = byId("workspace");
const notice = byId("notice");
const viewButtons = [...document.querySelectorAll("[data-view]")];
const moduleTools = byId("module-tools");
const saveOptions = byId("save-options");
const editors = new Map();

let history = new DocumentHistory(emptyNote(), true);
let currentView = "edit";
let activeId;
let editingMode = "content";
let spatialView = "scroll";
let selectedIds = [];
let gesture;
const camera = { x: 0, y: 0, zoom: 1 };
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
  for (const id of ["open", "save", "save-as"]) byId(id).disabled = busy;
}

function activate(id, extend = false, preserve = false) {
  activeId = id;
  if (!preserve) {
    const parent = locate(history.current.root, id)?.parent;
    const previousParent = locate(history.current.root, selectedIds[0])?.parent;
    if (extend && parent && parent === previousParent) {
      selectedIds = selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id];
      if (!selectedIds.length) selectedIds = [id];
      activeId = selectedIds.at(-1);
    } else selectedIds = id ? [id] : [];
  }
  const selection = locate(history.current.root, id);
  const module = contentModules.get(selection?.block.type);
  const owner = history;
  const controls = editingMode === "composition" ? [] : [
    ...(editors.get(id)?.controls ?? []),
    ...(module?.tools?.({
      report,
      editSource: () => { currentView = "source"; renderView(); },
      update: change => owner === history && changeBlock(id, change),
    }) ?? []),
  ];
  moduleTools.replaceChildren(...controls.map(control => {
    const button = document.createElement("button");
    button.textContent = control.label;
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", control.run);
    return button;
  }));
  workspace.querySelector("[data-resize]")?.remove();
  for (const host of workspace.querySelectorAll("[data-block-id]")) {
    const selecting = currentView === "edit" && editingMode === "composition";
    if (selecting && selectedIds.includes(host.dataset.blockId)) host.dataset.selected = "true";
    else delete host.dataset.selected;
    const movable = selecting && host.parentElement.classList.contains("freeform");
    host.toggleAttribute("data-manipulate", movable);
    if (movable && host.dataset.blockId === activeId) {
      const handle = document.createElement("span");
      handle.dataset.resize = "";
      handle.title = "Drag to resize";
      host.append(handle);
    }
  }
  if (editingMode === "composition" && currentView === "edit") renderComposition();
}

function changeDocument(change, render = true) {
  try {
    if (history.commit(change) && render) renderView();
    report();
    updateStatus();
    return true;
  } catch (error) {
    report(error.message, true);
    return false;
  }
}

function changeBlock(id, change) {
  return changeDocument(data => {
    const entry = locate(data.root, id);
    if (entry) change(entry.block.data, data);
  });
}

function renderComposition() {
  const { root } = history.current;
  const entry = locate(root, activeId) ?? locate(root, root.id);
  const tree = byId("hierarchy");
  const fields = byId("fields");
  tree.replaceChildren();
  fields.replaceChildren();
  function addTree(block, depth = 0) {
    const button = document.createElement("button");
    button.textContent = labelBlock(block, contentModules);
    button.style.paddingInlineStart = (9 + depth * 13) + "px";
    button.setAttribute("aria-current", selectedIds.includes(block.id));
    button.addEventListener("click", event => activate(block.id, event.shiftKey));
    tree.append(button);
    for (const child of block.children ?? []) addTree(child, depth + 1);
  }
  addTree(root);

  function edit(change) {
    changeDocument(data => change(locate(data.root, entry.block.id), data));
  }
  function field(label, value, write, options) {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    const control = document.createElement(options ? "select" : "input");
    for (const option of options ?? []) control.add(new Option(option.label ?? option, option.value ?? option));
    control.value = value ?? "";
    control.addEventListener("change", () => {
      edit(selection => write(selection, control.value));
      if (control.isConnected) control.value = value ?? "";
    });
    wrapper.append(control);
    fields.append(wrapper);
    return control;
  }
  function number(label, key) {
    field(label, entry.block[key], ({ block }, value) => {
      if (value === "") delete block[key];
      else block[key] = Number(value);
    }).type = "number";
  }
  function action(label, run) {
    const button = document.createElement("button");
    button.textContent = label;
    button.addEventListener("click", run);
    fields.append(button);
  }

  field("Block name", entry.block.label, ({ block }, value) => { block.label = value; });
  for (const [axis, label] of [["width", "Width"], ["height", "Height"]]) {
    const value = entry.block[axis];
    field(label + " mode", Number.isFinite(value) ? "fixed" : value ?? "auto", ({ block }, option) => {
      block[axis] = option === "fixed" ? (axis === "width" ? 680 : 420) : option;
    }, ["fixed", ...sizeModes]);
    if (Number.isFinite(value)) number(label, axis);
  }
  if (entry.block.children) {
    field("Layout", entry.block.layout, ({ block }, next) => {
      if (block.layout !== next) {
        convertLayout(block, next);
        requestAnimationFrame(() => report(next === "grid"
          ? "Placed blocks row by row in reading order." : "Layout changed. Reading order is unchanged."));
      }
    }, [...layouts.keys()]);
    const layoutNote = document.createElement("p");
    layoutNote.className = "help";
    layoutNote.textContent = "Conversion keeps reading order. Grid assigns new cells. Returning to freeform restores saved positions.";
    fields.append(layoutNote);
    number("Gap", "gap");
    number("Padding", "padding");
    field("Alignment", entry.block.align, ({ block }, value) => {
      if (!value) delete block.align;
      else block.align = value;
    }, [{ value: "", label: "Default" }, "start", "center", "end", "stretch"]);
    field("Clipping", entry.block.clip ? "clip" : "visible", ({ block }, value) => {
      block.clip = value === "clip";
    }, ["visible", "clip"]);
    for (const [key, label] of [["background", "Background"], ["border", "Border"]]) {
      field(label + " color", entry.block[key], ({ block }, value) => {
        if (value === "") delete block[key];
        else block[key] = value;
      }).placeholder = "#ffffff";
    }
  }
  if (entry.parent?.layout === "freeform") {
    for (const [key, label] of [["x", "X"], ["y", "Y"], ["width", "Placed width"], ["height", "Placed height"]]) {
      field(label, freePlacement(entry.block, entry.index)[key], ({ block, index }, value) => {
        if (value === "") return;
        const placement = { ...freePlacement(block, index), [key]: Number(value) };
        block.placement ??= {};
        block.placement.free = placement;
      }).type = "number";
    }
  }
  if (entry.block.layout === "grid") {
    number("Columns", "columns");
    number("Rows", "rows");
  }
  if (entry.parent?.layout === "grid") {
    const grid = entry.block.placement?.grid;
    for (const [key, label] of [["column", "Column"], ["row", "Row"], ["columns", "Column span"], ["rows", "Row span"]]) {
      field(label, grid?.[key], ({ block, parent, index }, value) => {
        if (value === "") { if (block.placement) delete block.placement.grid; return; }
        const columns = parent.columns ?? 2;
        block.placement ??= {};
        block.placement.grid ??= { column: index % columns + 1,
          row: Math.min(Math.floor(index / columns) + 1, parent.rows ?? 2), columns: 1, rows: 1 };
        block.placement.grid[key] = Number(value);
      }).type = "number";
    }
  }
  if (entry.parent && ["grid", "freeform"].includes(entry.parent.layout)) {
    action("Bring forward", () => edit(selection => changeStack(selection, 1)));
    action("Send backward", () => edit(selection => changeStack(selection, -1)));
  }
  for (const property of contentModules.get(entry.block.type)?.properties ?? []) {
    field(property.label, entry.block.data[property.key],
      ({ block }, value) => { block.data[property.key] = value; }, property.options);
  }
  if (entry.parent) {
    for (const [label, direction] of [["Earlier in reading order", -1], ["Later in reading order", 1]]) {
      action(label, () => edit(({ parent }) => reorderBlocks(parent, selectedIds, direction)));
    }
    action("Duplicate", () => edit(({ parent }) => {
      const selection = parent.children.filter(block => selectedIds.includes(block.id));
      const copies = selection.map(cloneBlock);
      parent.children.splice(parent.children.indexOf(selection.at(-1)) + 1, 0, ...copies);
      selectedIds = copies.map(block => block.id);
      activeId = selectedIds.at(-1);
    }));
    action("Delete", () => edit(({ parent }) => {
      parent.children = parent.children.filter(block => !selectedIds.includes(block.id));
      activeId = parent.id;
      selectedIds = [parent.id];
    }));
    const targets = [];
    function gather(block) {
      if (!block.children || selectedIds.includes(block.id)) return;
      if (block.id !== entry.parent.id) targets.push(block);
      block.children.forEach(gather);
    }
    gather(root);
    if (targets.length) {
      const target = document.createElement("select");
      target.setAttribute("aria-label", "Destination container");
      for (const block of targets) target.add(new Option(labelBlock(block, contentModules), block.id));
      fields.append(target);
      action("Move into container", () => edit((_, data) => {
        const ids = locate(data.root, activeId).parent.children.map(item => item.id).filter(id => selectedIds.includes(id));
        transferBlocks(data.root, ids, target.value);
      }));
    }
  }

  const insert = document.createElement("select");
  insert.setAttribute("aria-label", "Block to add");
  for (const [type, module] of contentModules) {
    if (module.create) insert.add(new Option(module.label, type));
  }
  for (const layout of layouts.keys()) insert.add(new Option(layout + " container", "container:" + layout));
  fields.append(insert);
  action("Add block", () => {
    const block = insert.value.startsWith("container:")
      ? createContainer(insert.value.slice("container:".length))
      : createContent(insert.value, contentModules.get(insert.value));
    const previous = activeId;
    activeId = block.id;
    selectedIds = [block.id];
    if (!changeDocument(data => {
      const selection = locate(data.root, entry.block.id);
      (selection.block.children ? selection.block : selection.parent).children.push(block);
    })) {
      activeId = previous;
      selectedIds = [previous];
    }
  });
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
  if (currentView === "edit" && editingMode === "content") {
    const blocks = contentBlocks(history.current.root);
    if (blocks.every(block => block.type === "markdown") && blocks.length === editors.size
        && blocks.every(block => editors.has(block.id))) {
      for (const block of blocks) editors.get(block.id).sync(block.data);
    } else renderView();
  } else renderView();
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
  byId("sidebar").hidden = currentView !== "edit" || editingMode !== "composition";
  byId("compose").setAttribute("aria-current", editingMode === "composition");
  byId("content").setAttribute("aria-current", editingMode === "content");
  if (!locate(history.current.root, activeId)) {
    activeId = undefined;
    selectedIds = [];
  }
  selectedIds = selectedIds.filter(id => locate(history.current.root, id));
  byId("spatial-view").value = spatialView;
  byId("camera-tools").hidden = currentView === "source" || spatialView !== "canvas";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";

  if (currentView === "source") {
    renderSource();
  } else if (currentView === "preview" || editingMode === "composition") {
    showPaper(workspace, history.current, undefined, spatialView, camera);
    if (editingMode === "composition" && currentView === "edit") activate(activeId ?? history.current.root.id, false, selectedIds.length > 0);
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
    }, spatialView, camera);
    activate(activeId ?? editors.keys().next().value);
  }
  updateStatus();
}

function updateCamera() {
  const paper = workspace.querySelector(".canvas-frame .paper");
  if (paper) paper.style.transform = "translate(" + camera.x + "px, " + camera.y + "px) scale(" + camera.zoom + ")";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";
}

function resetCamera() {
  Object.assign(camera, { x: 0, y: 0, zoom: 1 });
  updateCamera();
}

function zoom(factor) {
  camera.zoom = Math.min(4, Math.max(.2, camera.zoom * factor));
  updateCamera();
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

function open() {
  return fileOperation("Open", async () => {
    const result = await pickDocument();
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
    spatialView = data.preset.view;
    resetCamera();
    activeId = undefined;
    selectedIds = [];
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

workspace.addEventListener("click", event => {
  if (currentView !== "edit") return;
  const hit = event.target.closest("[data-block-id]");
  if (!hit) return;
  event.target.closest("a") && event.preventDefault();
  if (editingMode === "composition" && hit.dataset.blockId === activeId && !event.shiftKey) return;
  activate(hit.dataset.blockId, event.shiftKey);
});

byId("spatial-view").addEventListener("change", event => {
  spatialView = event.target.value;
  if (currentView !== "source") renderView();
});
byId("zoom-in").addEventListener("click", () => zoom(1.25));
byId("zoom-out").addEventListener("click", () => zoom(.8));
byId("reset-camera").addEventListener("click", resetCamera);
workspace.addEventListener("wheel", event => {
  if (spatialView !== "canvas" || currentView === "source" || !event.ctrlKey) return;
  event.preventDefault();
  zoom(event.deltaY > 0 ? .9 : 1.1);
}, { passive: false });

workspace.addEventListener("pointerdown", event => {
  if (currentView === "source") return;
  const node = event.target.closest("[data-block-id]");
  if (spatialView === "canvas" && (event.button === 1 || (event.button === 0 && (event.altKey || !node)))) {
    gesture = { kind: "pan", x: camera.x, y: camera.y, startX: event.clientX, startY: event.clientY };
  } else if (currentView === "edit" && editingMode === "composition" && event.button === 0
      && !event.shiftKey && node?.hasAttribute("data-manipulate")) {
    const id = node.dataset.blockId;
    if (!selectedIds.includes(id)) activate(id);
    gesture = { kind: "block", node, id, startX: event.clientX, startY: event.clientY,
      resize: event.target.hasAttribute("data-resize"), left: Number.parseFloat(node.style.left),
      top: Number.parseFloat(node.style.top), width: node.offsetWidth, height: node.offsetHeight };
  } else return;
  event.preventDefault();
  gesture.pointerId = event.pointerId;
  workspace.setPointerCapture(event.pointerId);
});

workspace.addEventListener("pointermove", event => {
  if (gesture?.pointerId !== event.pointerId) return;
  const x = event.clientX - gesture.startX;
  const y = event.clientY - gesture.startY;
  if (gesture.kind === "pan") {
    camera.x = gesture.x + x;
    camera.y = gesture.y + y;
    updateCamera();
    return;
  }
  const factor = spatialView === "canvas" ? camera.zoom : 1;
  gesture.dx = Math.round(x / factor);
  gesture.dy = Math.round(y / factor);
  const { node, dx, dy } = gesture;
  if (gesture.resize) {
    node.style.width = Math.max(20, gesture.width + dx) + "px";
    node.style.height = Math.max(20, gesture.height + dy) + "px";
  } else {
    node.style.left = (gesture.left + dx) + "px";
    node.style.top = (gesture.top + dy) + "px";
  }
});

function endGesture(event, canceled) {
  if (gesture?.pointerId !== event.pointerId) return;
  const finished = gesture;
  gesture = undefined;
  if (finished.kind !== "block" || (!finished.dx && !finished.dy)) return;
  if (canceled) { renderView(); return; }
  const { id, dx, dy, resize } = finished;
  const ids = resize ? [id] : selectedIds.includes(id) ? selectedIds : [id];
  if (!changeDocument(data => {
    const parent = locate(data.root, id)?.parent;
    if (parent?.layout !== "freeform") return;
    for (const [index, block] of parent.children.entries()) {
      if (ids.includes(block.id)) moveFreeBlock(block, index, resize ? { width: dx, height: dy } : { x: dx, y: dy });
    }
  })) renderView();
}
workspace.addEventListener("pointerup", event => endGesture(event, false));
workspace.addEventListener("pointercancel", event => endGesture(event, true));

for (const [id, mode] of [["compose", "composition"], ["content", "content"]]) {
  byId(id).addEventListener("click", () => {
    if (!discardDraft()) return;
    editingMode = mode;
    currentView = "edit";
    renderView();
  });
}

byId("open").addEventListener("click", open);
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
