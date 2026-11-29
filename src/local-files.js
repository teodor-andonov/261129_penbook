import { formatForFile, formats } from "./formats.js";

const fileTypes = [...formats].map(([name, format]) => ({
  description: "Penbook " + name.toUpperCase(),
  accept: { [format.mime]: [format.extension] },
}));

export async function pickDocument(importOnly = false) {
  if (!importOnly && typeof window.showOpenFilePicker === "function") {
    const [handle] = await window.showOpenFilePicker({ types: fileTypes, multiple: false });
    return { file: await handle.getFile(), handle };
  }
  return new Promise(resolve => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".html,.json";
    input.addEventListener("change", () => resolve({ file: input.files[0] }), { once: true });
    input.addEventListener("cancel", () => resolve(undefined), { once: true });
    input.click();
  });
}

export async function saveDocument(data, { handle, format, filename, downloadOnly = false, directory }) {
  const text = format.encode(data);
  const supportsSavePicker = typeof window.showSaveFilePicker === "function";
  if (directory && !handle) handle = await directory.getFileHandle(filename, { create: true });
  if (!handle && !downloadOnly && supportsSavePicker) {
    handle = await window.showSaveFilePicker({
      suggestedName: filename,
      excludeAcceptAllOption: true,
      types: fileTypes.filter(type => Object.hasOwn(type.accept, format.mime)),
    });
    if (formatForFile(handle.name) !== format) throw new Error("Use the " + format.extension + " extension.");
  }

  if (handle && !downloadOnly) {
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

export async function listDocuments(directory) {
  const files = [];
  for await (const handle of directory.values()) {
    if (handle.kind === "file" && /\.(html|json)$/i.test(handle.name)) files.push(handle);
  }
  return files.sort((a, b) => a.name.localeCompare(b.name));
}
