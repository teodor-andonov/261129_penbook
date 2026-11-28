import { contentModules, layouts, views } from "./document.js";
import { applyAppearance } from "./spatial.js";

export const verticalFlow = {
  validate(block) {
    if (block.gap !== undefined && (!Number.isFinite(block.gap) || block.gap < 0)) {
      throw new Error("Gap in block " + block.id + " must be a nonnegative number.");
    }
  },
  arrange(host, block) {
    host.classList.add("vertical-flow");
    if (block.gap !== undefined) host.style.gap = block.gap + "px";
  },
};

export const scrollView = {
  frame(host, paper) {
    host.replaceChildren(paper);
  },
};

export function renderPaper(data, mountContent, embedded = false) {
  const paper = renderBlock(data.root);
  paper.classList.add("paper");
  paper.setAttribute("aria-label", data.title);
  return paper;

  function renderBlock(block) {
    const host = document.createElement(block === data.root ? "article" : "div");
    host.dataset.blockId = block.id;
    applyAppearance(host, block);
    if (block.z !== undefined) host.style.zIndex = block.z;
    if (block.kind === "container") {
      const layout = layouts.get(block.layout);
      const geometry = layout.arrange(host, block);
      if (block.gap !== undefined) host.style.gap = block.gap + "px";
      for (const [index, child] of block.children.entries()) {
        const childHost = renderBlock(child);
        const mainAxis = block.layout === "horizontal-flow" ? "width" : "height";
        if (child[mainAxis] === "fill" && !Number.isFinite(block[mainAxis]) && block[mainAxis] !== "fill") {
          childHost.style[mainAxis] = "fit-content";
        }
        layout.place?.(childHost, child, index, block, geometry);
        host.append(childHost);
      }
    } else {
      host.classList.add("content-block");
      const module = contentModules.get(block.type);
      if (mountContent && module?.mountEditor) {
        mountContent(host, block, module);
      } else if (module) {
        host.append(module.present(block.data, { resources: data.resources ?? {}, embedded }));
      } else {
        const placeholder = document.createElement("p");
        placeholder.className = "unsupported";
        placeholder.textContent = "Unsupported content: " + block.type;
        host.append(placeholder);
      }
    }
    return host;
  }
}

export function showPaper(host, data, mountContent, view = data.preset.view, camera = { x: 0, y: 0, zoom: 1 }) {
  views.get(view).frame(host, renderPaper(data, mountContent), camera);
}
