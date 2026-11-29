import { contentModules, layouts } from "./document.js";
import { changeStack, cloneBlock, createContainer, createContent, labelBlock, locate, reorderBlocks, transferBlocks } from "./blocks.js";
import { convertLayout, freePlacement, sizeModes } from "./spatial.js";

const byId = id => document.getElementById(id);

export function renderComposition({
  root, activeId, selectedIds, select, selectNext, changeDocument, report, newContainer,
}) {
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
    button.addEventListener("click", event => {
      select(block.id, event.shiftKey);
    });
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
    control.setAttribute("aria-label", label);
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
    button.dataset.command = label;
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
      selectNext(copies.map(block => block.id));
    }));
    action("Delete", () => edit(({ parent }) => {
      parent.children = parent.children.filter(block => !selectedIds.includes(block.id));
      selectNext([parent.id]);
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
      ? { ...createContainer(insert.value.slice("container:".length)), ...newContainer }
      : createContent(insert.value, contentModules.get(insert.value));
    changeDocument(data => {
      const selection = locate(data.root, entry.block.id);
      (selection.block.children ? selection.block : selection.parent).children.push(block);
      selectNext([block.id]);
    });
  });
}
