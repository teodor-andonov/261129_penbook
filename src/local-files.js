import { formatForFile, formats } from "./formats.js";

const fileTypes = [...formats].map(([name, format]) => ({
  description: "Penbook " + name.toUpperCase(),
  accept: { [format.mime]: [format.extension] },
}));

let useStandardPicker = false;

export async function pickDocument() {
  if (useStandardPicker || typeof window.showOpenFilePicker !== "function") return pickWithFileInput();
  try {
    const [handle] = await window.showOpenFilePicker({ types: fileTypes, multiple: false });
    return { file: await handle.getFile(), handle };
  } catch (error) {
    if (error.name !== "NotAllowedError" && error.name !== "SecurityError") throw error;
    useStandardPicker = true;
    if (navigator.userActivation?.isActive) return pickWithFileInput();
    throw new Error("The browser blocked file access. Click Open again to select the file.", { cause: error });
  }
}

function pickWithFileInput() {
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".html,.json";
    input.addEventListener("change", () => resolve({ file: input.files[0] }), { once: true });
    input.addEventListener("cancel", () => resolve(undefined), { once: true });
    input.click();
  });
}

export async function saveDocument(data, { handle, format, filename }) {
  const text = format.encode(data);
  const supportsSavePicker = typeof window.showSaveFilePicker === "function";
  if (!handle && supportsSavePicker) {
    handle = await window.showSaveFilePicker({
      suggestedName: filename,
      excludeAcceptAllOption: true,
      types: fileTypes.filter(type => Object.hasOwn(type.accept, format.mime)),
    });
    if (formatForFile(handle.name) !== format) throw new Error("Use the " + format.extension + " extension.");
  }

  if (handle) {
    const stream = await handle.createWritable();
    try {
      await stream.write(text);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => {});
      throw error;
    }
    return { handle, filename: handle.name, format };
  }

  const url = URL.createObjectURL(new Blob([text], { type: format.mime + ";charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return undefined;
}
