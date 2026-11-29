export function text(id, markdown, options = {}) {
  return { id, kind: "content", type: "markdown", data: { markdown }, ...options };
}

export function container(id, layout, children, options = {}) {
  return { id, kind: "container", layout, children, ...options };
}

export function doc(id, title, root, extras = {}) {
  return { format: "penbook", version: 1, id, title, preset: { view: "scroll" }, root, ...extras };
}

export function illustration() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#dbe5db";
  ctx.fillRect(0, 0, 320, 192);
  ctx.fillStyle = "#e9c185";
  ctx.beginPath();
  ctx.arc(248, 49, 24, 0, Math.PI * 2);
  ctx.fill();
  for (const [color, scale, y] of [["#688b7e", 1, 102], ["#a2ae8a", 1.4, 132], ["#384e48", .7, 150]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, y + 18);
    ctx.lineTo(84 * scale, y - 46);
    ctx.lineTo(144 * scale, y - 13);
    ctx.lineTo(218 * scale, y - 23);
    ctx.lineTo(320, y + 9);
    ctx.lineTo(320, 192);
    ctx.lineTo(0, 192);
    ctx.fill();
  }
  return { "site-study": { mime: "image/png", bytes: canvas.toDataURL("image/png").split(",")[1] } };
}

export function image(id, caption, options = {}) {
  return { id, kind: "content", type: "image", data: { resource: "site-study", alt: "Layered hills at the study site",
    caption, fit: "contain" }, ...options };
}

export function svg(id, view, drawing, options = {}) {
  return { id, kind: "content", type: "svg", data: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + view + '">' + drawing + '</svg>', fit: "fill",
  }, ...options };
}

export function area(column, row, columns = 1, rows = 1) {
  return { placement: { grid: { column, row, columns, rows } } };
}

export function sheet() {
  const grid = container("site-grid", "grid", [
    text("sheet-title", "# Hillside field station\n\nSite study / Sheet A01", { ...area(1, 1, 3), label: "Sheet title" }),
    image("site-west", "West approach", { ...area(1, 2), label: "West approach" }),
    image("site-south", "South approach", { ...area(2, 2), label: "South approach" }),
    text("sheet-notes", "### Field notes\n\nFollow the ridge. Keep the south path open.", { ...area(3, 2), label: "Field notes" }),
    svg("sheet-overlay", "0 0 840 490",
      '<path d="M24 115 H816 M24 452 H816 M276 170 V420" fill="none" stroke="#466f62" stroke-width="2" stroke-dasharray="7 4"/>',
      { ...area(1, 1, 3, 2), label: "Transparent annotation", z: 10 }),
  ], { width: 840, height: 490, padding: 28, columns: 3, rows: 2, gap: 14 });
  return doc("sheet-demo", "Hillside field station", grid, { resources: illustration() });
}

export function at(x, y, width, height) {
  return { placement: { free: { x, y, width, height } } };
}

export function board() {
  return doc("board-demo", "Field station moodboard", container("board", "freeform", [
    text("board-title", "# Field station\n\nMaterials and views", { ...at(-140, -50, 330, 130) }),
    image("board-landscape", "Evening approach", { ...at(150, 105, 390, 250), label: "Evening approach" }),
    image("board-detail", "Same image, closer crop", { ...at(460, 245, 240, 165), label: "Approach detail" }),
    svg("board-swatches", "0 0 240 82",
      '<rect width="60" height="82" fill="#688b7e"/><rect x="60" width="60" height="82" fill="#a2ae8a"/><rect x="120" width="60" height="82" fill="#e9c185"/><rect x="180" width="60" height="82" fill="#384e48"/>',
      { ...at(-90, 270, 240, 82), label: "Swatches", z: 2 }),
    text("board-brief", "### Material notes\n\n- Warm timber\n- Muted green metal\n- Leave the rock visible", { ...at(560, 0, 230, 195), label: "Material notes" }),
  ], { width: "unbounded", height: "unbounded", padding: 26, background: "#f7f5ed" }),
  { preset: { view: "canvas", mode: "composition" }, resources: illustration() });
}

export function mixed() {
  return doc("mixed-demo", "Field station design notes", container("mixed", "vertical-flow", [
    text("mixed-title", "# Field station design notes\n\nWorking composition"),
    container("mixed-row", "horizontal-flow", [
      text("mixed-notes", "### Constraints\n\nObserve first light. Keep the trail open.", { width: 210 }),
      container("mixed-grid", "grid", [
        image("mixed-photo", "Ridge line", area(1, 1)),
        text("mixed-caption", "#### Section A\n\nTrace the winter route.", area(2, 1)),
      ], { width: 410, height: 185, padding: 8, background: "#e7eee5", columns: 2, rows: 1, gap: 12 }),
    ], { gap: 15, label: "Site row" }),
    container("mixed-board", "freeform", [
      image("mixed-inner-image", "", at(20, 32, 220, 135)),
      text("mixed-inner-note", "The path continues beyond the frame.", at(296, 114, 255, 80)),
    ], { width: 620, height: 174, clip: true, background: "#eeece5", label: "Clipped board" }),
  ], { width: 730, height: "auto", padding: 34 }), { resources: illustration() });
}

export function notebook() {
  const cover = container("page-cover", "vertical-flow", [
    text("page-cover-content", "# Hillside field notes\n\n28 November 2026\n\n- Mark the approach from the south.\n- Check the view from the ridge."),
  ], { width: 660, height: 860, padding: 54, label: "Walk notes", background: "#fffefa" });
  const second = container("page-second", "vertical-flow", [
    text("page-second-content", "## Next visit\n\nBring the site plan and a tape measure."),
  ], { width: 660, height: 860, padding: 54, label: "Next visit", background: "#fffefa" });
  const template = container("page-template", "vertical-flow", [
    text("page-template-text", "## Field notes\n\nRecord an observation here."),
  ], { width: 660, height: 860, padding: 54, background: "#fffefa", clip: true });
  return doc("notebook-demo", "Hillside field notes", container("pages", "vertical-flow", [cover, second], { padding: 16 }),
    { preset: { view: "paged", mode: "content", pageTemplate: template } });
}

export function stress() {
  const children = Array.from({ length: 240 }, (_, index) => index % 12 === 0
    ? image("stress-image-" + index, "Reference " + (index + 1), { height: 76 })
    : text("stress-text-" + index, "### Observation " + (index + 1) + "\n\nCheck access, daylight and the view from the trail."));
  return doc("stress-demo", "Stress fixture (240 blocks)", container("stress-root", "vertical-flow", children, { width: 680 }),
    { preset: { view: "scroll", mode: "composition" }, resources: illustration() });
}

export function workshop() {
  const root = container("workshop-note", "vertical-flow", [
    text("workshop-heading", "# Workshop follow-up\n\nSend the draft agenda by Thursday. Leave *ten minutes* for questions."),
    image("workshop-image", "Field station study for the workshop", { height: 205 }),
    text("workshop-checklist", "## Before Friday\n\n- Confirm the room.\n- Print the handouts.\n- Review the site study."),
  ], { width: 680, height: "auto" });
  return doc("workshop-demo", "Workshop follow-up", root, { resources: illustration() });
}
