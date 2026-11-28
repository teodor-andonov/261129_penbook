import { validateDocument } from "./document.js";
import { renderPaper } from "./presentation.js";
import paperStyles from "./paper.css?raw";

function decodeSource(source) {
  let data;
  try { data = JSON.parse(source); }
  catch { throw new Error("The document source is not valid JSON."); }
  return validateDocument(data);
}

function encodeSource(data) {
  return JSON.stringify(validateDocument(data), null, 2);
}

const json = {
  extension: ".json", mime: "application/json",
  decode: decodeSource,
  encode: data => encodeSource(data) + "\n",
};

const escapes = { "<": "\\u003c", ">": "\\u003e", "&": "\\u0026" };
const html = {
  extension: ".html", mime: "text/html",
  decode(text) {
    const template = document.createElement("template");
    template.innerHTML = text;
    const sources = template.content.querySelectorAll("script#document-source");
    if (sources.length !== 1 || sources[0].getAttribute("type") !== "application/json") {
      throw new Error("Expected one inert Penbook document-source script.");
    }
    return decodeSource(sources[0].textContent);
  },
  encode(data) {
    const source = encodeSource(data).replace(/[<>&]/g, character => escapes[character]);
    const title = document.createElement("title");
    title.textContent = data.title;
    return [
      "<!doctype html>",
      "<!-- Penbook v1. Edit only the JSON in script#document-source. Reopen and save in Penbook to refresh the presentation. -->",
      '<html lang="en">',
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">',
      '<script id="document-source" type="application/json">',
      source,
      "</script>",
      title.outerHTML,
      "<style>",
      paperStyles,
      "</style>",
      "</head>",
      '<body class="reader">',
      renderPaper(data).outerHTML,
      "</body>",
      "</html>",
      "",
    ].join("\n");
  },
};

export const formats = new Map([["html", html], ["json", json]]);

export function formatForFile(name) {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  const format = [...formats.values()].find(candidate => candidate.extension === extension);
  if (!format) throw new Error("Choose a Penbook .html or .json file.");
  return format;
}
