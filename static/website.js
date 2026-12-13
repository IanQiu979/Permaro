for (const view of document.querySelectorAll(".web-view")) {
  const selector = view.querySelector("select");
  selector.onchange = () => {
    view.querySelector("iframe").src = selector.value;
  };
}
const folder = document.querySelector("[name=site]");
if (folder) {
  folder.addEventListener("change", () => {
    const list = document.getElementById("site-paths");
    list.replaceChildren();
    const files = Array.from(folder.files);
    let size = 0;
    for (const file of files) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = "paths";
      input.value = file.webkitRelativePath.split("/").slice(1).join("/");
      list.append(input);
      size += file.size;
    }
    const error =
      files.length > 100
        ? "Choose a folder with up to 100 files."
        : size > 10 * 1024 ** 2
          ? "This folder exceeds 10 MiB."
          : "";
    folder.setCustomValidity(error);
    document.getElementById("folder-count").textContent =
      error || (files.length ? files.length + " files selected" : "");
  });
}
const sourceEditor = document.querySelector(".source-editor");
if (sourceEditor) {
  const form = sourceEditor.querySelector("form");
  const previewButton = form.querySelector("[formtarget]");
  const refresh = () => form.requestSubmit(previewButton);
  let timer;
  sourceEditor.ontoggle = () => {
    if (sourceEditor.open) {
      refresh();
      form.elements.html.focus({ preventScroll: true });
    }
  };
  form.elements.html.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 550);
  };
  form.onsubmit = () => clearTimeout(timer);
}
