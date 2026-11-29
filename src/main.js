import { installWorkspaceChrome } from "./workspace-chrome.js";
import "./app.css";
import "./setup.js";
import { version } from "../package.json";
import { contentBlocks, contentModules, DocumentHistory, validateDocument } from "./document.js";
import { formatForFile, formats } from "./formats.js";
import { listDocuments, pickDocument, saveDocument } from "./local-files.js";
import { createPaperRenderer, framePaper, pageBlocks } from "./presentation.js";
import { builtInPresets, configuredDocument, newPage } from "./presets.js";
import { bindPresetControls, bindCommandPalette, createCommands } from "./workspace-controls.js";
import { locate } from "./blocks.js";
import { moveFreeBlock } from "./spatial.js";
import { renderComposition } from "./composition-panel.js";

const byId = id => document.getElementById(id);
const workspace = byId("workspace");
const notice = byId("notice");
const viewButtons = [...document.querySelectorAll("[data-view]")];
const moduleTools = byId("module-tools");
const saveOptions = byId("save-options");
const editors = new Map();
const paperRenderer = createPaperRenderer();
const commands = createCommands();
const buildCommit = import.meta.env.VITE_BUILD_COMMIT?.slice(0, 7);
const narrowWorkspace = matchMedia("(max-width: 800px)");
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const panelVisibility = {};
const sidePanels = {
  hierarchy: { panel: "hierarchy-panel", toggle: "toggle-blocks", close: "close-blocks" },
  properties: { panel: "properties", toggle: "toggle-properties", close: "close-properties" },
};
const visualScroll = { x: 0, y: 0 };

let activePreset = structuredClone(builtInPresets.get("Standard"));
let history = new DocumentHistory(configuredDocument(activePreset, "Untitled note"), true);
let currentView = "edit";
let activeId;
let editingMode = "content";
let spatialView = "scroll";
let selectedIds = [];
let gesture;
const camera = { x: 0, y: 0, zoom: 1, page: 0 };
let source = null;
let destination;
let busy = false;
let explorerOpen = false;
let directory;
let saveTarget;
let visibleModuleControls = [];

function showTheme() {
  let saved;
  try { saved = localStorage.getItem("penbook.theme"); }
  catch { /* Theme still follows the device when settings are unavailable. */ }
  const dark = themeOverride ?? (saved ? saved === "dark" : systemDark.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#252525" : "#f7f7f7";
  byId("theme-toggle").textContent = dark ? "Light theme" : "Dark theme";
}

let themeOverride;
showTheme();
systemDark.addEventListener("change", showTheme);
commands.bind("theme", byId("theme-toggle"), () => {
  themeOverride = document.documentElement.dataset.theme !== "dark";
  try { localStorage.setItem("penbook.theme", themeOverride ? "dark" : "light"); }
  catch { /* The current session still keeps its theme. */ }
  showTheme();
}, { label: "Toggle light or dark theme" });

function showPanels() {
  const composition = currentView === "edit" && editingMode === "composition";
  const filesVisible = explorerOpen && activePreset.panels?.explorer !== false;
  for (const [key, ids] of Object.entries(sidePanels)) {
    const enabled = activePreset.panels?.[key] !== false;
    const covered = filesVisible && (key === "hierarchy" || narrowWorkspace.matches);
    const visible = composition && enabled && !covered && (panelVisibility[key] ?? !narrowWorkspace.matches);
    byId(ids.panel).hidden = !visible;
    byId(ids.toggle).disabled = !enabled;
    byId(ids.toggle).setAttribute("aria-expanded", visible);
  }
  byId("explorer").hidden = !filesVisible;
  byId("files").setAttribute("aria-expanded", filesVisible);
  byId("composition-tools").hidden = !composition;
}

for (const [key, ids] of Object.entries(sidePanels)) {
  commands.bind("panel:" + key, byId(ids.toggle), () => {
    panelVisibility[key] = byId(ids.panel).hidden;
    if (panelVisibility[key] && (key === "hierarchy" || narrowWorkspace.matches)) explorerOpen = false;
    if (panelVisibility[key] && narrowWorkspace.matches) {
      for (const sibling of Object.keys(sidePanels)) if (sibling !== key) panelVisibility[sibling] = false;
    }
    showPanels();
  });
  byId(ids.close).addEventListener("click", () => {
    panelVisibility[key] = false;
    showPanels();
    byId(ids.toggle).focus();
  });
}
narrowWorkspace.addEventListener("change", () => {
  if (narrowWorkspace.matches && Object.values(sidePanels).every(ids => !byId(ids.panel).hidden)) {
    panelVisibility.properties = false;
  }
  showPanels();
});

function sourceBlocks() {
  return contentBlocks(history.current.root).filter(block => contentModules.get(block.type)?.readSource);
}

function report(message = "", error = false) {
  notice.textContent = message;
  notice.dataset.error = error;
  const feedback = document.querySelector("dialog[open] [data-dialog-feedback]");
  if (feedback) {
    feedback.textContent = message;
    feedback.hidden = !message;
    feedback.dataset.error = error;
  }
}

function hasDraft() {
  return source !== null && source.field.value !== source.original;
}

function updateNavigationStatus() {
  byId("mode-state").textContent = (currentView === "edit" ? editingMode + " · " : "")
    + spatialView + (spatialView === "canvas" ? " · " + Math.round(camera.zoom * 100) + "%" : "")
    + " · v" + version + (buildCommit ? " · " + buildCommit : "");
}

function updateStatus() {
  byId("document-title").textContent = byId("document-title").title = history.current.title;
  byId("file-state").textContent = [
    destination?.filename ?? "No file selected",
    history.dirty ? "Unsaved changes" : destination ? "Saved" : "",
    hasDraft() ? "Unapplied source" : "",
  ].filter(Boolean).join(" · ");
  byId("file-state").dataset.dirty = history.dirty || hasDraft();
  updateNavigationStatus();
  byId("undo").disabled = !history.canUndo || hasDraft();
  byId("redo").disabled = !history.canRedo || hasDraft();
  for (const id of ["new", "open", "save", "save-as", "choose-folder", "refresh-folder", "save-to-folder", "import", "download"]) {
    byId(id).disabled = busy;
  }
  for (const button of byId("explorer").querySelectorAll("[data-open-file]")) button.disabled = busy;
}

function refreshModuleTools() {
  for (const [button, control] of visibleModuleControls) {
    if (control.selected) button.setAttribute("aria-pressed", control.selected());
  }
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
  id = activeId;
  const selection = locate(history.current.root, id);
  const module = contentModules.get(selection?.block.type);
  const owner = history;
  const controls = editingMode === "composition" ? [] : [
    ...(editors.get(id)?.controls ?? []),
    ...(module?.tools?.({
      report,
      editSource: () => switchView("source", id),
      update: change => owner === history && changeBlock(id, change),
    }) ?? []),
  ];
  commands.clear("module");
  visibleModuleControls = controls.map(control => {
    const button = document.createElement("button");
    button.textContent = control.label;
    button.addEventListener("mousedown", event => event.preventDefault());
    commands.bind("module:" + control.label, button, control.run, { group: "module" });
    return [button, control];
  });
  moduleTools.replaceChildren(...visibleModuleControls.map(([button]) => button));
  refreshModuleTools();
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
  if (editingMode === "composition" && currentView === "edit") renderComposition({
    root: history.current.root, activeId, selectedIds, report, changeDocument, newContainer: activePreset.newContainer, commands,
    select(id, extend) {
      const page = spatialView === "paged" ? pageBlocks(history.current.root).findIndex(candidate => locate(candidate, id)) : -1;
      activate(id, extend);
      if (page >= 0 && page !== camera.page) {
        camera.page = page;
        renderView();
      }
    },
    selectNext(ids) {
      selectedIds = ids;
      activeId = ids.at(-1);
    },
  });
  moduleTools.hidden = activePreset.panels?.tools === false;
}

function changeDocument(change) {
  try {
    if (history.commit(change)) renderView();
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

function commitBlock(id, module, markdown, typing = false) {
  try {
    history.commit(data => {
      const block = locate(data.root, id)?.block;
      if (!block) throw new Error("This block is unavailable.");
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
  if (hasDraft()) return;
  const previousPreset = JSON.stringify(history.current.preset);
  if (!history[direction]()) return;
  if (JSON.stringify(history.current.preset) !== previousPreset) syncActivePreset(history.current.preset);
  renderView();
  report(direction === "undo" ? "Undid last change." : "Redid last change.");
}

function renderView() {
  const scroll = { x: workspace.scrollLeft, y: workspace.scrollTop };
  source = null;
  history.endTyping();
  for (const button of viewButtons) button.setAttribute("aria-current", button.dataset.view === currentView);
  byId("command-bar").dataset.screen = currentView;
  byId("command-bar").dataset.mode = editingMode;
  const composition = currentView === "edit" && editingMode === "composition";
  showPanels();
  if (!composition) commands.clear("composition");
  byId("context-bar").hidden = currentView === "source";
  byId("compose").setAttribute("aria-current", editingMode === "composition");
  byId("content").setAttribute("aria-current", editingMode === "content");
  if (!locate(history.current.root, activeId)) {
    activeId = undefined;
    selectedIds = [];
  }
  selectedIds = selectedIds.filter(id => locate(history.current.root, id));
  byId("spatial-view").value = spatialView;
  byId("spatial-view").disabled = currentView === "source";
  workspace.dataset.spatial = currentView === "source" ? "source" : spatialView;
  byId("camera-tools").hidden = currentView === "source" || spatialView !== "canvas";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";

  const pages = pageBlocks(history.current.root);
  camera.page = Math.min(camera.page, Math.max(0, pages.length - 1));
  byId("page-tools").hidden = currentView === "source" || spatialView !== "paged";
  byId("previous-page").disabled = camera.page === 0;
  byId("next-page").disabled = camera.page >= pages.length - 1;
  byId("add-page").hidden = currentView !== "edit";
  byId("page-number").textContent = pages.length ? (camera.page + 1) + " / " + pages.length : "No fixed pages";
  if (currentView === "source") {
    paperRenderer.destroy();
    renderSource();
  } else {
    const contentMode = currentView === "edit" && editingMode === "content";
    const paper = paperRenderer.render(history.current, contentMode ? (host, block, module) => {
      const editor = module.mountEditor(host, block.data, {
        commit: (markdown, typing) => commitBlock(block.id, module, markdown, typing),
        activate: () => { if (activeId !== block.id) activate(block.id); },
        undo: () => stepHistory("undo"),
        redo: () => stepHistory("redo"),
        endTyping: () => history.endTyping(),
        refreshTools: () => { if (activeId === block.id) refreshModuleTools(); },
      });
      editors.set(block.id, editor);
      const destroy = editor.destroy;
      editor.destroy = () => { editors.delete(block.id); destroy(); };
      return editor;
    } : undefined);
    framePaper(workspace, paper, history.current, spatialView, camera);
    if (currentView === "edit") {
      const firstVisible = paper.querySelector(":scope.paged-paper > :not(.outside-page) .content-block")?.dataset.blockId;
      activate(activeId ?? (composition ? history.current.root.id : firstVisible ?? editors.keys().next().value),
        false, selectedIds.length > 0);
    } else {
      commands.clear("module");
      visibleModuleControls = [];
      moduleTools.replaceChildren();
      for (const host of workspace.querySelectorAll("[data-selected], [data-manipulate]")) {
        delete host.dataset.selected;
        delete host.dataset.manipulate;
      }
      workspace.querySelector("[data-resize]")?.remove();
    }
  }
  workspace.scrollTo(scroll.x, scroll.y);
  updateStatus();
}

function updateCamera() {
  const paper = workspace.querySelector(".canvas-frame .paper");
  if (paper) paper.style.transform = "translate(" + camera.x + "px, " + camera.y + "px) scale(" + camera.zoom + ")";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";
  updateNavigationStatus();
}

function resetCamera() {
  Object.assign(camera, { x: 0, y: 0, zoom: 1, page: 0 });
  updateCamera();
}

function zoom(factor, point) {
  const frame = workspace.querySelector(".canvas-frame");
  if (!frame) return;
  const bounds = frame.getBoundingClientRect();
  const x = point ? point.clientX - bounds.left : frame.clientWidth / 2;
  const y = point ? point.clientY - bounds.top : frame.clientHeight / 2;
  const next = Math.min(4, Math.max(.15, camera.zoom * factor));
  const ratio = next / camera.zoom;
  camera.x = x - (x - camera.x) * ratio;
  camera.y = y - (y - camera.y) * ratio;
  camera.zoom = next;
  updateCamera();
}

function fitCamera(onlyOverflow = false) {
  const frame = workspace.querySelector(".canvas-frame");
  const paper = frame?.firstElementChild;
  if (!paper?.offsetWidth || !paper.offsetHeight) return;
  const fitted = Math.min(frame.clientWidth / paper.offsetWidth, frame.clientHeight / paper.offsetHeight);
  if (onlyOverflow && fitted >= 1) return;
  camera.zoom = Math.max(.05, Math.min(1, fitted));
  camera.x = (frame.clientWidth - paper.offsetWidth * camera.zoom) / 2;
  camera.y = (frame.clientHeight - paper.offsetHeight * camera.zoom) / 2;
  updateCamera();
}

let sourceSelection;

function switchView(next, selection) {
  if (next === currentView || !discardDraft()) return;
  const sourceBefore = currentView === "source";
  if (!sourceBefore) {
    visualScroll.x = workspace.scrollLeft;
    visualScroll.y = workspace.scrollTop;
  }
  currentView = next;
  sourceSelection = selection;
  renderView();
  if (next === "source") workspace.scrollTo(0, 0);
  else if (sourceBefore) workspace.scrollTo(visualScroll.x, visualScroll.y);
  report();
}

function renderSource() {
  const blocks = sourceBlocks();
  const id = sourceSelection ?? (blocks.some(block => block.id === activeId) ? activeId : blocks[0]?.id);
  const block = blocks.find(candidate => candidate.id === id);
  const module = block && contentModules.get(block.type);
  const panel = document.createElement("section");
  panel.className = "source-panel";
  panel.innerHTML = '<label for="source-block">Source to edit</label><select id="source-block"></select>'
    + '<label for="block-source"></label><textarea id="block-source" spellcheck="false"></textarea>'
    + '<div class="source-actions"><button class="primary">Apply</button><button>Discard</button></div>';

  const selection = panel.querySelector("select");
  selection.add(new Option("Document JSON", "", false, !block));
  for (const candidate of blocks) {
    const candidateModule = contentModules.get(candidate.type);
    const firstLine = candidateModule.readSource(candidate.data).split("\n", 1)[0];
    selection.add(new Option(candidate.label || firstLine.slice(0, 56) || candidateModule.sourceLabel,
      candidate.id, false, candidate.id === block?.id));
  }
  selection.addEventListener("change", () => {
    if (!discardDraft()) { selection.value = block?.id ?? ""; return; }
    sourceSelection = selection.value;
    renderView();
    byId("source-block").focus();
  });

  const field = panel.querySelector("textarea");
  panel.querySelector('label[for="block-source"]').textContent = module?.sourceLabel ?? "Document source (resources omitted)";
  const [apply, discard] = panel.querySelectorAll("button");
  const { resources, ...composition } = history.current;
  field.value = block ? module.readSource(block.data) : JSON.stringify(composition, null, 2);
  source = { field, original: field.value };

  function refreshDraft() {
    apply.disabled = discard.disabled = !hasDraft();
    updateStatus();
  }
  field.addEventListener("input", refreshDraft);
  apply.addEventListener("click", () => {
    if (block) {
      if (!commitBlock(block.id, module, field.value)) return;
      source.original = field.value;
      refreshDraft();
    } else {
      try {
        const next = JSON.parse(field.value);
        if (Object.hasOwn(next, "resources")) throw new Error("Resource bytes are managed through the editor.");
        if (resources) next.resources = resources;
        validateDocument(next);
        const previousPreset = JSON.stringify(history.current.preset);
        history.commit(draft => {
          for (const key of Object.keys(draft)) delete draft[key];
          Object.defineProperties(draft, Object.getOwnPropertyDescriptors(next));
        });
        if (JSON.stringify(next.preset) !== previousPreset) syncActivePreset(next.preset);
        renderView();
      } catch (error) { report(error.message, true); return; }
    }
    report("Source applied.");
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

async function openFile(file, handle) {
  const format = formatForFile(file.name);
  const data = format.decode(await file.text());
  if ((history.dirty || hasDraft()) && !window.confirm("Discard your unsaved changes and open this file?")) {
    report("Open canceled.");
    return;
  }
  loadDocument(data, { handle, filename: file.name, format });
  report("Opened " + file.name + ".");
}

function open(importOnly = false) {
  return fileOperation("Open", async () => {
    const result = await pickDocument(importOnly);
    if (!result?.file) { report("Open canceled."); return; }
    await openFile(result.file, result.handle);
  });
}

function save(formatName, target) {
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
    if (target === "folder") {
      let exists = false;
      try { await directory.getFileHandle(filename); exists = true; }
      catch (error) { if (error.name !== "NotFoundError") throw error; }
      if (exists && !window.confirm("Replace " + filename + " in the workspace folder?")) {
        report("Save canceled.");
        return;
      }
    }
    const saved = await saveDocument(snapshot, {
      handle: formatName ? undefined : destination?.handle, format, filename,
      directory: target === "folder" ? directory : undefined, downloadOnly: target === "download",
    });
    if (saved) {
      destination = saved;
      history.markSaved(snapshot);
      report("Saved " + saved.filename + ".");
      if (target === "folder") {
        try { await refreshFolder(); }
        catch { report("Saved " + saved.filename + ". The folder listing could not refresh."); }
      }
    } else {
      report("Requested a download of " + filename + ".");
    }
  });
}

workspace.addEventListener("click", event => {
  if (currentView !== "edit") return;
  const hit = event.target.closest("[data-block-id]");
  if (!hit) return;
  if (event.target.closest("a")) event.preventDefault();
  if (editingMode === "composition" && hit.dataset.blockId === activeId && !event.shiftKey) return;
  activate(hit.dataset.blockId, event.shiftKey);
});

function syncActivePreset(preset) {
  activePreset = structuredClone(preset);
  spatialView = preset.view;
  editingMode = preset.mode ?? "content";
}

function loadDocument(data, file) {
  const next = new DocumentHistory(data, !!file);
  paperRenderer.destroy();
  history = next;
  destination = file;
  syncActivePreset(data.preset);
  currentView = "edit";
  visualScroll.x = visualScroll.y = 0;
  resetCamera();
  activeId = sourceSelection = undefined;
  selectedIds = [];
  workspace.scrollTo(0, 0);
  renderView();
  if (spatialView === "canvas") fitCamera(true);
  if (!file && editingMode === "content") editors.get(activeId)?.focus?.();
}

function changePage(delta) {
  camera.page = Math.max(0, camera.page + delta);
  activeId = undefined;
  selectedIds = [];
  renderView();
  workspace.scrollTo(0, 0);
}
commands.bind("previous-page", byId("previous-page"), () => changePage(-1), { label: "Previous page" });
commands.bind("next-page", byId("next-page"), () => changePage(1), { label: "Next page" });
commands.bind("add-page", byId("add-page"), () => {
  changeDocument(data => {
    newPage(data.root, data.preset);
    camera.page = pageBlocks(data.root).length - 1;
    activeId = undefined;
    selectedIds = [];
  });
});

bindPresetControls({
  current: () => activePreset,
  replace(preset) {
    if (!discardDraft()) return false;
    syncActivePreset(preset);
    renderView();
    return true;
  },
  create(preset, title) {
    if ((history.dirty || hasDraft()) && !window.confirm("Discard unsaved changes and create a new document?")) return false;
    loadDocument(configuredDocument(preset, title));
    return true;
  },
  save() {
    if (hasDraft()) { report("Apply or discard the source draft first.", true); return; }
    if (changeDocument(data => { data.preset = structuredClone(activePreset); })) report("Document preset updated. Save the file to keep it.");
  },
  report,
  commands,
});
bindCommandPalette(commands);

byId("spatial-view").addEventListener("change", event => {
  spatialView = event.target.value;
  if (currentView !== "source") renderView();
});
commands.bind("zoom-in", byId("zoom-in"), () => zoom(1.25), { label: "Zoom in" });
commands.bind("zoom-out", byId("zoom-out"), () => zoom(.8), { label: "Zoom out" });
commands.bind("fit-camera", byId("fit-camera"), () => fitCamera(), { label: "Fit board to view" });
commands.bind("reset-camera", byId("reset-camera"), resetCamera);
workspace.addEventListener("wheel", event => {
  if (spatialView !== "canvas" || currentView === "source" || !event.ctrlKey) return;
  event.preventDefault();
  zoom(event.deltaY > 0 ? .9 : 1.1, event);
}, { passive: false });

workspace.addEventListener("pointerdown", event => {
  if (currentView === "source" || gesture) return;
  const node = event.target.closest("[data-block-id]");
  if (spatialView === "canvas" && (event.button === 1 || (event.button === 0 && (event.altKey || !node)))) {
    gesture = { kind: "pan", x: camera.x, y: camera.y, startX: event.clientX, startY: event.clientY };
    workspace.setAttribute("data-panning", "");
  } else if (currentView === "edit" && editingMode === "composition" && event.button === 0
      && !event.shiftKey && node?.hasAttribute("data-manipulate")) {
    const id = node.dataset.blockId;
    if (!selectedIds.includes(id)) activate(id);
    const resize = event.target.hasAttribute("data-resize");
    const moved = resize ? [node] : [...node.parentElement.children]
      .filter(sibling => selectedIds.includes(sibling.dataset.blockId));
    gesture = { kind: "block", node, id, startX: event.clientX, startY: event.clientY,
      resize, moved: moved.map(item => ({
        node: item, left: Number.parseFloat(item.style.left), top: Number.parseFloat(item.style.top),
      })), width: node.offsetWidth, height: node.offsetHeight,
      originalWidth: node.style.width, originalHeight: node.style.height };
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
    for (const item of gesture.moved) {
      item.node.style.left = (item.left + dx) + "px";
      item.node.style.top = (item.top + dy) + "px";
    }
  }
});

function endGesture(event, canceled) {
  if (gesture?.pointerId !== event.pointerId) return;
  const finished = gesture;
  gesture = undefined;
  if (finished.kind === "pan") {
    workspace.removeAttribute("data-panning");
    if (canceled) {
      camera.x = finished.x;
      camera.y = finished.y;
      updateCamera();
    }
    return;
  }
  if (!finished.dx && !finished.dy) return;
  if (canceled) {
    finished.node.style.width = finished.originalWidth;
    finished.node.style.height = finished.originalHeight;
    for (const item of finished.moved) {
      item.node.style.left = item.left + "px";
      item.node.style.top = item.top + "px";
    }
    return;
  }
  const { id, dx, dy, resize, moved } = finished;
  const ids = new Set(moved.map(item => item.node.dataset.blockId));
  if (!changeDocument(data => {
    const parent = locate(data.root, id)?.parent;
    if (parent?.layout !== "freeform") return;
    for (const [index, block] of parent.children.entries()) {
      if (ids.has(block.id)) moveFreeBlock(block, index, resize ? { width: dx, height: dy } : { x: dx, y: dy });
    }
  })) renderView();
}
workspace.addEventListener("pointerup", event => endGesture(event, false));
workspace.addEventListener("pointercancel", event => endGesture(event, true));
workspace.addEventListener("lostpointercapture", event => endGesture(event, true));

for (const [id, mode] of [["compose", "composition"], ["content", "content"]]) {
  commands.bind(id, byId(id), () => {
    if (currentView !== "edit" || editingMode === mode) return;
    editingMode = mode;
    renderView();
  });
}

commands.bind("open", byId("open"), () => open());
commands.bind("save", byId("save"), () => save(), { shortcut: "Ctrl S" });
function chooseSaveFormat(target) {
  saveTarget = target;
  byId("save-title").textContent = target === "folder" ? "Save a copy to folder" : target === "download" ? "Download" : "Save as";
  saveOptions.returnValue = "";
  saveOptions.showModal();
}
commands.bind("save-as", byId("save-as"), () => chooseSaveFormat(), { shortcut: "Ctrl Shift S" });
commands.bind("save-to-folder", byId("save-to-folder"), () => chooseSaveFormat("folder"));
commands.bind("download", byId("download"), () => chooseSaveFormat("download"));
commands.bind("import", byId("import"), () => open(true));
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
    save(button.value, saveTarget);
  });
}
commands.bind("undo", byId("undo"), () => stepHistory("undo"), { shortcut: "Ctrl Z" });
commands.bind("redo", byId("redo"), () => stepHistory("redo"), { shortcut: "Ctrl Shift Z" });

for (const button of viewButtons) {
  commands.bind("view:" + button.dataset.view, button, () => switchView(button.dataset.view));
}

byId("hierarchy").addEventListener("keydown", event => {
  const row = event.target.closest("[data-tree-id]");
  if (!row) return;
  const next = {
    ArrowUp: row.previousElementSibling,
    ArrowDown: row.nextElementSibling,
    Home: row.parentElement.firstElementChild,
    End: row.parentElement.lastElementChild,
  }[event.key];
  if (next) {
    event.preventDefault();
    next.focus();
  }
});

workspace.addEventListener("keydown", event => {
  if (event.target !== workspace || spatialView !== "paged" || !["PageUp", "PageDown"].includes(event.key)) return;
  event.preventDefault();
  commands.run(event.key === "PageUp" ? "previous-page" : "next-page");
});

document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]")) return;
  if (event.key === "Escape" && explorerOpen && !event.target.closest(".ProseMirror, textarea, input, select")) {
    byId("close-files").click();
    return;
  }
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "k") {
    event.preventDefault();
    byId("commands").click();
  } else if (key === "s") {
    event.preventDefault();
    commands.run(event.shiftKey ? "save-as" : "save");
  } else if ((key === "z" || key === "y") && !event.target.matches("textarea, input, select")) {
    event.preventDefault();
    commands.run(key === "y" || event.shiftKey ? "redo" : "undo");
  }
});
window.addEventListener("beforeunload", event => {
  if (!history.dirty && !hasDraft()) return;
  event.preventDefault();
});

commands.bind("files", byId("files"), () => {
  if (activePreset.panels?.explorer === false) {
    report("Enable the Files panel in Presets to open it.");
    return;
  }
  explorerOpen = !explorerOpen;
  showPanels();
  if (explorerOpen) byId("close-files").focus();
});
byId("close-files").addEventListener("click", () => {
  explorerOpen = false;
  showPanels();
  byId("files").focus();
});

function fileButton(host, name, run) {
  const button = document.createElement("button");
  button.textContent = name;
  button.dataset.openFile = "";
  button.addEventListener("click", run);
  host.append(button);
}

async function refreshFolder(selected = directory) {
  const handles = await listDocuments(selected);
  const listing = byId("folder-files");
  listing.replaceChildren();
  for (const handle of handles) {
    fileButton(listing, handle.name, () => fileOperation("Open", async () => openFile(await handle.getFile(), handle)));
  }
  directory = selected;
  byId("folder-name").textContent = directory.name + (handles.length ? "" : " · No Penbook files");
  byId("refresh-folder").hidden = false;
  byId("save-to-folder").hidden = false;
}

commands.bind("choose-folder", byId("choose-folder"), () => fileOperation("Choose folder", async () => {
  if (!window.showDirectoryPicker) throw new Error("Folder access is unavailable. Use Import or Download.");
  const selected = await window.showDirectoryPicker({ mode: "readwrite" });
  await refreshFolder(selected);
  report("Opened workspace " + selected.name + ".");
}));
commands.bind("refresh-folder", byId("refresh-folder"), () => fileOperation("Refresh folder", async () => {
  await refreshFolder();
  report("Folder listing refreshed.");
}));

for (const [stem, name] of [
  ["workshop-note", "Workshop follow-up"],
  ["architectural-sheet", "Architectural sheet"],
  ["moodboard", "Moodboard"],
  ["paged-notebook", "Paged notebook"],
  ["mixed-composition", "Mixed composition"],
]) {
  fileButton(byId("demo-files"), name, () => fileOperation("Open", async () => {
    const filename = stem + ".html";
    const response = await fetch(import.meta.env.BASE_URL + "demos/" + filename);
    if (!response.ok) throw new Error("The demo could not be loaded.");
    await openFile(new File([await response.blob()], filename, { type: "text/html" }));
  }));
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { byId("offline-state").textContent = "Ready offline"; })
    .catch(() => { byId("offline-state").textContent = "Offline setup unavailable"; });
}

installWorkspaceChrome(commands);
renderView();
editors.get(activeId)?.focus?.();
