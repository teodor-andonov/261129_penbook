const imageTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif", "image/bmp"]);
const fitOptions = ["contain", "cover", "fill"];
const fitProperty = { key: "fit", label: "Image fit", options: fitOptions };
const svgNamespace = "http://www.w3.org/2000/svg";
const svgElements = new Set("svg g title desc path rect circle ellipse line polyline polygon text tspan".split(" "));
const svgAttributes = new Set(("viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-opacity "
  + "fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity "
  + "transform preserveAspectRatio font-size font-family font-weight text-anchor dominant-baseline").split(" "));

export function validateResources(resources) {
  for (const resource of Object.values(resources)) {
    if (!resource || !imageTypes.has(resource.mime) || typeof resource.bytes !== "string"
        || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(resource.bytes)) {
      throw new Error("Invalid embedded image resource.");
    }
  }
}

function pickFile(accept) {
  return new Promise(resolve => {
    const field = document.createElement("input");
    field.type = "file";
    field.accept = accept;
    field.addEventListener("change", () => resolve(field.files[0]), { once: true });
    field.addEventListener("cancel", () => resolve(), { once: true });
    field.click();
  });
}

async function readImage(file) {
  if (!imageTypes.has(file.type)) throw new Error("Choose a supported raster image.");
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const parts = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  }
  return { mime: file.type, bytes: btoa(parts.join("")) };
}

export const imageModule = {
  label: "Image",
  create: () => ({ resource: null, alt: "", caption: "", fit: "contain" }),
  properties: [{ key: "alt", label: "Alternative text" }, { key: "caption", label: "Caption" }, fitProperty],
  validate(data) {
    if (data.resource !== null && (typeof data.resource !== "string" || !data.resource)
        || typeof data.alt !== "string" || typeof data.caption !== "string" || !fitOptions.includes(data.fit)) {
      throw new Error("Invalid image block.");
    }
  },
  present(data, { resources, embedded }) {
    const figure = document.createElement("figure");
    figure.className = "media-block";
    const resource = data.resource && Object.hasOwn(resources, data.resource) && resources[data.resource];
    if (resource) {
      const image = document.createElement("img");
      image.alt = data.alt;
      image.style.objectFit = data.fit;
      if (embedded) image.dataset.resource = data.resource;
      else image.src = "data:" + resource.mime + ";base64," + resource.bytes;
      figure.append(image);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "missing-image";
      placeholder.textContent = data.resource ? "Image unavailable" : "Choose an image in Content mode";
      figure.append(placeholder);
    }
    if (data.caption) {
      const caption = document.createElement("figcaption");
      caption.textContent = data.caption;
      figure.append(caption);
    }
    return figure;
  },
  tools({ update, report }) {
    return [{
      label: "Choose image",
      async run() {
        try {
          const file = await pickFile([...imageTypes].join(","));
          if (!file) return;
          const resource = await readImage(file);
          update((data, doc) => {
            doc.resources ??= {};
            const match = Object.entries(doc.resources).find(([, item]) =>
              item.mime === resource.mime && item.bytes === resource.bytes);
            const id = match?.[0] ?? crypto.randomUUID();
            if (!match) doc.resources[id] = resource;
            data.resource = id;
            if (!data.alt) data.alt = file.name;
          });
        } catch (error) { report(error.message, true); }
      },
    }];
  },
};

function safeSvg(source) {
  if (/<!DOCTYPE/i.test(source)) throw new Error("SVG document types are unsupported.");
  const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== svgNamespace) throw new Error("Expected valid SVG.");
  function copy(node) {
    const element = document.createElementNS(svgNamespace, node.localName);
    for (const attribute of node.attributes) {
      if (attribute.namespaceURI || !svgAttributes.has(attribute.name) || /[\\\\]|url\s*\(/i.test(attribute.value)) continue;
      element.setAttribute(attribute.name, attribute.value);
    }
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) element.append(child.textContent);
      if (child.namespaceURI === svgNamespace && svgElements.has(child.localName)) element.append(copy(child));
    }
    return element;
  }
  return copy(root);
}

const defaultSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><rect x="5" y="5" width="190" height="110" rx="8" fill="none" stroke="#4c6b55"/></svg>';

export const svgModule = {
  label: "SVG",
  sourceLabel: "SVG",
  create: () => ({ svg: defaultSvg, fit: "contain" }),
  properties: [{ ...fitProperty, label: "SVG fit" }],
  validate(data) {
    if (typeof data.svg !== "string" || !fitOptions.includes(data.fit)) throw new Error("Invalid SVG block.");
    if (typeof document !== "undefined") safeSvg(data.svg);
  },
  readSource: data => data.svg,
  writeSource: (data, svg) => { data.svg = svg; },
  present(data) {
    const svg = safeSvg(data.svg);
    svg.classList.add("svg-block");
    svg.setAttribute("preserveAspectRatio", { contain: "xMidYMid meet", cover: "xMidYMid slice", fill: "none" }[data.fit]);
    return svg;
  },
  tools({ update, editSource, report }) {
    return [
      { label: "Edit SVG source", run: editSource },
      {
        label: "Import SVG",
        async run() {
          try {
            const file = await pickFile(".svg,image/svg+xml");
            if (!file) return;
            const svg = await file.text();
            update(data => { data.svg = svg; });
          } catch (error) { report(error.message, true); }
        },
      },
    ];
  },
};
