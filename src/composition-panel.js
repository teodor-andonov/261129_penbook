import { contentModules, layouts } from "./document.js";
import { changeStack, cloneBlock, createContainer, createContent, labelBlock, locate, reorderBlocks, transferBlocks } from "./blocks.js";
import { convertLayout, freePlacement, sizeModes } from "./spatial.js";

const byId = id => document.getElementById(id);

export function renderComposition({
  root, activeId, selectedIds, select, selectNext, changeDocument, report, newContainer, commands,
}) {
  const entry = locate(root, activeId) ?? locate(root, root.id);
  const tree = byId("hierarchy");
  const fields = byId("fields");
  const toolbar = byId("composition-tools");
  const focused = document.activeElement;
  const focusKey = focused.dataset.control;
  const focusedInProperties = fields.contains(focused);
  const focusedInToolbar = toolbar.contains(focused);
  const rows = new Map([...tree.children].map(button => [button.dataset.treeId, button]));
  let position = 0;
  commands.clear("composition");
  fields.replaceChildren();
  toolbar.replaceChildren();
  function addTree(block, depth = 0) {
    let button = rows.get(block.id);
    if (!button) {
      button = document.createElement("button");
      button.dataset.treeId = block.id;
    }
    rows.delete(block.id);
    button.textContent = labelBlock(block, contentModules);
    button.title = button.textContent;
    button.style.paddingInlineStart = (8 + Math.min(7, depth) * 12) + "px";
    button.toggleAttribute("data-container", !!block.children);
    button.setAttribute("aria-current", selectedIds.includes(block.id));
    button.onclick = event => {
      select(block.id, event.shiftKey);
    };
    if (tree.children[position] !== button) tree.insertBefore(button, tree.children[position] ?? null);
    position += 1;
    for (const child of block.children ?? []) addTree(child, depth + 1);
  }
  addTree(root);
  for (const button of rows.values()) button.remove();

  function edit(change) {
    changeDocument(data => change(locate(data.root, entry.block.id), data));
  }
  let group;
  function startGroup(label) {
    group = document.createElement("fieldset");
    group.className = "property-group";
    const heading = document.createElement("legend");
    heading.textContent = label;
    group.append(heading);
    fields.append(group);
  }
  function field(label, value, write, options, fullWidth = false) {
    const wrapper = document.createElement("label");
    wrapper.classList.toggle("full-width", fullWidth);
    wrapper.textContent = label;
    const control = document.createElement(options ? "select" : "input");
    control.dataset.control = label;
    control.setAttribute("aria-label", label);
    for (const option of options ?? []) control.add(new Option(option.label ?? option, option.value ?? option));
    control.value = value ?? "";
    control.addEventListener("change", () => {
      edit(selection => write(selection, control.value));
      if (control.isConnected) control.value = value ?? "";
    });
    wrapper.append(control);
    group.append(wrapper);
    return control;
  }
  function number(label, key) {
    field(label, entry.block[key], ({ block }, value) => {
      if (value === "") delete block[key];
      else block[key] = Number(value);
    }).type = "number";
  }
  function action(label, run, host = group) {
    const button = document.createElement("button");
    button.textContent = label;
    button.dataset.control = label;
    commands.bind("compose:" + label, button, run, { group: "composition", available: () => true });
    host.append(button);
    return button;
  }

  const insert = document.createElement("select");
  insert.dataset.control = "Block to add";
  insert.setAttribute("aria-label", "Block to add");
  for (const [type, module] of contentModules) {
    if (module.create) insert.add(new Option(module.label, type));
  }
  for (const layout of layouts.keys()) insert.add(new Option(layout + " container", "container:" + layout));
  toolbar.append(insert);
  action("Add block", () => {
    const block = insert.value.startsWith("container:")
      ? { ...createContainer(insert.value.slice("container:".length)), ...newContainer }
      : createContent(insert.value, contentModules.get(insert.value));
    changeDocument(data => {
      const selection = locate(data.root, entry.block.id);
      (selection.block.children ? selection.block : selection.parent).children.push(block);
      selectNext([block.id]);
    });
  }, toolbar).classList.add("primary");

  startGroup("Block");
  field("Block name", entry.block.label, ({ block }, value) => { block.label = value; }, undefined, true);
  for (const [axis, label] of [["width", "Width"], ["height", "Height"]]) {
    const value = entry.block[axis];
    field(label + " mode", Number.isFinite(value) ? "fixed" : value ?? "auto", ({ block }, option) => {
      block[axis] = option === "fixed" ? (axis === "width" ? 680 : 420) : option;
    }, ["fixed", ...sizeModes]);
    if (Number.isFinite(value)) number(label, axis);
  }
  if (entry.block.children) {
    startGroup("Layout");
    field("Layout", entry.block.layout, ({ block }, next) => {
      if (block.layout !== next) {
        convertLayout(block, next);
        requestAnimationFrame(() => report(next === "grid"
          ? "Placed blocks row by row in reading order." : "Layout changed. Reading order is unchanged."));
      }
    }, [...layouts.keys()], true);
    const layoutNote = document.createElement("p");
    layoutNote.className = "help full-width";
    layoutNote.textContent = "Conversion keeps reading order. Grid assigns new cells. Returning to freeform restores saved positions.";
    group.append(layoutNote);
    number("Gap", "gap");
    number("Padding", "padding");
    field("Alignment", entry.block.align, ({ block }, value) => {
      if (!value) delete block.align;
      else block.align = value;
    }, [{ value: "", label: "Default" }, "start", "center", "end", "stretch"]);
    field("Clipping", entry.block.clip ? "clip" : "visible", ({ block }, value) => {
      block.clip = value === "clip";
    }, ["visible", "clip"]);
    if (entry.block.layout === "grid") {
      number("Columns", "columns");
      number("Rows", "rows");
    }
  }
  if (entry.parent?.layout === "freeform") {
    startGroup("Placement");
    for (const [key, label] of [["x", "X"], ["y", "Y"], ["width", "Placed width"], ["height", "Placed height"]]) {
      field(label, freePlacement(entry.block, entry.index)[key], ({ block, index }, value) => {
        if (value === "") return;
        const placement = { ...freePlacement(block, index), [key]: Number(value) };
        block.placement ??= {};
        block.placement.free = placement;
      }).type = "number";
    }
  }
  if (entry.parent?.layout === "grid") {
    startGroup("Grid placement");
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
  if (entry.block.children) {
    startGroup("Appearance");
    for (const [key, label] of [["background", "Background"], ["border", "Border"]]) {
      field(label + " color", entry.block[key], ({ block }, value) => {
        if (value === "") delete block[key];
        else block[key] = value;
      }).placeholder = "Default";
    }
  }
  const properties = contentModules.get(entry.block.type)?.properties ?? [];
  if (properties.length) {
    startGroup("Content");
    for (const property of properties) {
      field(property.label, entry.block.data[property.key],
        ({ block }, value) => { block.data[property.key] = value; }, property.options, true);
    }
  }
  if (entry.parent) {
    startGroup("Order and nesting");
    if (["grid", "freeform"].includes(entry.parent.layout)) {
      action("Bring forward", () => edit(selection => changeStack(selection, 1)));
      action("Send backward", () => edit(selection => changeStack(selection, -1)));
    }
    for (const [label, direction] of [["Earlier in reading order", -1], ["Later in reading order", 1]]) {
      action(label, () => edit(({ parent }) => reorderBlocks(parent, selectedIds, direction)));
    }
    action("Duplicate", () => edit(({ parent }) => {
      const selection = parent.children.filter(block => selectedIds.includes(block.id));
      const copies = selection.map(cloneBlock);
      parent.children.splice(parent.children.indexOf(selection.at(-1)) + 1, 0, ...copies);
      selectNext(copies.map(block => block.id));
    }), toolbar);
    action("Delete", () => edit(({ parent }) => {
      parent.children = parent.children.filter(block => !selectedIds.includes(block.id));
      selectNext([parent.id]);
    }), toolbar);
    const targets = [];
    function gather(block) {
      if (!block.children || selectedIds.includes(block.id)) return;
      if (block.id !== entry.parent.id) targets.push(block);
      block.children.forEach(gather);
    }
    gather(root);
    if (targets.length) {
      const target = document.createElement("select");
      target.className = "full-width";
      target.dataset.control = "Destination container";
      target.setAttribute("aria-label", "Destination container");
      for (const block of targets) target.add(new Option(labelBlock(block, contentModules), block.id));
      group.append(target);
      action("Move into container", () => edit((_, data) => {
        const ids = locate(data.root, activeId).parent.children.map(item => item.id).filter(id => selectedIds.includes(id));
        transferBlocks(data.root, ids, target.value);
      })).classList.add("full-width");
    }
  }

  if (focusKey && (focusedInProperties || focusedInToolbar)) {
    const host = focusedInProperties ? fields : toolbar;
    const control = [...host.querySelectorAll("[data-control]")].find(node => node.dataset.control === focusKey);
    if (control) control.focus({ preventScroll: true });
    else (focusedInToolbar ? toolbar.querySelector("button")
      : [...tree.children].find(node => node.dataset.treeId === activeId))?.focus({ preventScroll: true });
  } else if (tree.contains(focused) && focused !== document.activeElement) {
    focused.focus({ preventScroll: true });
  }
}
