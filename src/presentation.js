import { contentModules, layouts, views } from "./document.js";

export const verticalFlow = {
  validate(block) {
    if (block.gap !== undefined && (!Number.isFinite(block.gap) || block.gap < 0)) {
      throw new Error("Gap in block " + block.id + " must be a nonnegative number.");
    }
  },
  arrange(host, block) {
    host.classList.add("vertical-flow");
    if (block.gap !== undefined) host.style.gap = block.gap + "px";
    if (block.width !== undefined) host.style.width = block.width + "px";
  },
};

export const scrollView = {
  frame(host, paper) {
    host.replaceChildren(paper);
  },
};

export function renderPaper(data, mountContent) {
  const paper = renderBlock(data.root);
  paper.classList.add("paper");
  paper.setAttribute("aria-label", data.title);
  return paper;

  function renderBlock(block) {
    const host = document.createElement(block === data.root ? "article" : "div");
    host.dataset.blockId = block.id;
    if (block.kind === "container") {
      layouts.get(block.layout).arrange(host, block);
      for (const child of block.children) host.append(renderBlock(child));
    } else {
      host.classList.add("content-block");
      const module = contentModules.get(block.type);
      if (mountContent && module?.mountEditor) {
        mountContent(host, block, module);
      } else if (module) {
        host.append(module.present(block.data));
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

export function showPaper(host, data, mountContent) {
  views.get(data.preset.view).frame(host, renderPaper(data, mountContent));
}
