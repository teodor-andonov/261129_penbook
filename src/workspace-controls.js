import { appPresets, builtInPresets, panelNames, storePreset } from "./presets.js";

const byId = id => document.getElementById(id);
const choices = () => new Map([...builtInPresets, ...appPresets()]);

function setChoices(control, firstLabel) {
  control.replaceChildren(new Option(firstLabel, ""));
  for (const name of choices().keys()) control.add(new Option(name, name));
}

export function bindPresetControls({ current, replace, create, save, report }) {
  const newDialog = byId("new-document");
  const settings = byId("presets");
  byId("new").addEventListener("click", () => {
    setChoices(byId("new-preset"), "Current active preset");
    newDialog.showModal();
  });
  byId("new-document-form").addEventListener("submit", event => {
    event.preventDefault();
    const title = byId("new-title").value.trim();
    if (!title) return;
    try {
      if (create(choices().get(byId("new-preset").value) ?? current(), title)) {
        newDialog.close();
        report();
      }
    } catch (error) { report(error.message, true); }
  });

  function syncForm() {
    byId("preferred-view").value = current().view;
    byId("preferred-mode").value = current().mode ?? "content";
    for (const key of ["gap", "padding"]) byId("new-container-" + key).value = current().newContainer?.[key] ?? "";
    for (const key of panelNames) byId("panel-" + key).checked = current().panels?.[key] !== false;
  }
  for (const key of ["gap", "padding"]) {
    const field = byId("new-container-" + key);
    field.addEventListener("change", () => {
      if (!field.checkValidity()) { field.reportValidity(); return; }
      const newContainer = { ...current().newContainer };
      if (field.value === "") delete newContainer[key];
      else newContainer[key] = field.valueAsNumber;
      replace({ ...current(), newContainer });
      syncForm();
    });
  }
  for (const key of panelNames) {
    const label = document.createElement("label");
    const field = document.createElement("input");
    field.type = "checkbox";
    field.id = "panel-" + key;
    label.append(field, " " + ({ hierarchy: "Hierarchy", properties: "Properties", tools: "Module tools", explorer: "Files" })[key]);
    byId("panel-settings").append(label);
    field.addEventListener("change", () => {
      replace({ ...current(), panels: { ...current().panels, [key]: field.checked } });
      syncForm();
    });
  }
  byId("preset-settings").addEventListener("click", () => {
    setChoices(byId("load-preset"), "Current settings");
    syncForm();
    settings.showModal();
  });
  byId("load-preset").addEventListener("change", event => {
    const preset = choices().get(event.target.value);
    if (preset) replace(preset);
    syncForm();
  });
  for (const [field, key] of [["preferred-view", "view"], ["preferred-mode", "mode"]]) {
    byId(field).addEventListener("change", event => {
      replace({ ...current(), [key]: event.target.value });
      syncForm();
    });
  }
  byId("save-app-preset").addEventListener("click", () => {
    const name = byId("app-preset-name").value.trim();
    if (!name || builtInPresets.has(name)) { report("Choose a name distinct from the built-in presets.", true); return; }
    try {
      storePreset(name, current());
      setChoices(byId("load-preset"), "Current settings");
      report("Saved app preset " + name + ".");
    } catch (error) { report(error.message, true); }
  });
  byId("save-document-preset").addEventListener("click", save);
  for (const button of document.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }
}

export function bindCommandPalette() {
  const dialog = byId("command-palette");
  const search = byId("command-search");
  const results = byId("command-results");
  function render() {
    const query = search.value.toLowerCase();
    const targets = [...document.querySelectorAll(
      "#new, #open, #save, #save-as, #undo, #redo, #compose, #content, [data-view], #module-tools button, #fields [data-command], #add-page",
    )].filter(button => button.checkVisibility() && !button.disabled && button.textContent.toLowerCase().includes(query));
    results.replaceChildren(...targets.map(button => {
      const result = document.createElement("button");
      result.textContent = button.textContent;
      result.addEventListener("click", () => { dialog.close(); button.click(); });
      return result;
    }));
  }
  byId("commands").addEventListener("click", () => {
    search.value = "";
    dialog.showModal();
    render();
    search.focus();
  });
  search.addEventListener("input", render);
  search.addEventListener("keydown", event => {
    if (event.key === "Enter") results.firstElementChild?.click();
  });
}
