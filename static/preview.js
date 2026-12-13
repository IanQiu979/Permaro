const cards = [...document.querySelectorAll(".thumbnail[data-preview]")];
const dialog = document.querySelector("#comparison");
const tasks = new WeakMap();

function clearPage(frame) {
  tasks.get(frame)?.abort();
  const old = frame.querySelector("img");
  if (old) {
    URL.revokeObjectURL(old.src);
    old.remove();
  }
}

async function showPage(card, frame, page) {
  clearPage(frame);
  const task = new AbortController();
  tasks.set(frame, task);
  const message = frame.querySelector(".page-message");
  message.textContent = "Loading page " + page + "…";
  const { preview, side, version } = card.dataset;
  try {
    const response = await fetch(preview.replace(/1\.png$/, page + ".png"), {
      cache: "no-store",
      signal: task.signal,
      credentials: "same-origin",
      redirect: "error",
    });
    if (task.signal.aborted) return;
    if (response.status === 401 || response.status === 404) {
      message.textContent = "Version or access changed. Refresh the project.";
      return;
    }
    const count = Number(response.headers.get("X-Page-Count"));
    if (!response.ok || !Number.isInteger(count) || count < 1) throw Error();
    if (response.status === 204) {
      message.textContent = "No matching page";
      return count;
    }
    if (response.headers.get("Content-Type") !== "image/png") throw Error();
    const data = await response.blob();
    if (task.signal.aborted) return;
    const image = new Image();
    image.alt =
      (side === "live" ? "Live" : "Draft") +
      " v" +
      version +
      ", page " +
      page +
      " of " +
      count;
    image.src = URL.createObjectURL(data);
    image.hidden = true;
    frame.append(image);
    await image.decode();
    if (task.signal.aborted) return;
    message.textContent = "";
    image.hidden = false;
    return count;
  } catch {
    if (!task.signal.aborted) {
      clearPage(frame);
      message.textContent =
        "Preview unavailable. " +
        (frame === card
          ? "Use the download option."
          : "Close comparison to download the PDF.");
    }
  }
}

const byId = (id) => document.getElementById(id);
const copy = byId("copy-link");
copy.onclick = async () => {
  const link = byId("permalink").textContent;
  try {
    await navigator.clipboard.writeText(link);
    copy.querySelector("span").textContent = "Copied";
    setTimeout(
      () => (copy.querySelector("span").textContent = "Copy link"),
      2000,
    );
  } catch {
    window.prompt("Copy the permanent link", link);
  }
};

function setupReader(frame) {
  const reader = byId("reader");
  const expanded = byId("expanded");
  const expand = byId("expand");
  const back = byId("back-page");
  const forward = byId("forward-page");
  const smaller = byId("smaller");
  const larger = byId("larger");
  const scale = byId("scale");
  let page = 1,
    pages = 1,
    zoom = 100;

  async function navigate(number) {
    page = number;
    back.disabled = forward.disabled = true;
    frame.scrollTo(0, 0);
    frame.setAttribute(
      "aria-label",
      "Live v" + frame.dataset.version + ", page " + page + ", scroll for more",
    );
    const position = byId("position");
    position.textContent = "Page " + page;
    pages = (await showPage(frame, frame, page)) || pages;
    position.textContent = page + " / " + pages;
    back.disabled = page <= 1;
    forward.disabled = page >= pages;
  }
  back.onclick = () => navigate(page - 1);
  forward.onclick = () => navigate(page + 1);
  function resize(value) {
    const ratio = value / zoom;
    const x = (frame.scrollLeft + frame.clientWidth / 2) * ratio;
    const y = frame.scrollTop * ratio;
    zoom = value;
    scale.textContent = zoom + "%";
    frame.style.setProperty("--zoom", zoom / 100);
    frame.scrollTo(x - frame.clientWidth / 2, y);
    smaller.disabled = zoom <= 50;
    larger.disabled = zoom >= 200;
  }
  smaller.onclick = () => resize(zoom - 25);
  larger.onclick = () => resize(zoom + 25);
  scale.onclick = () => resize(100);
  let compact;
  function move(open) {
    if (open)
      compact = { zoom, page, top: frame.scrollTop, left: frame.scrollLeft };
    (open ? expanded : byId("viewer-slot")).append(reader);
    expand.querySelector("span").textContent = open ? "Close" : "Expand";
    if (open) expanded.showModal();
    resize(open ? 100 : compact.zoom);
    const restore = !open && page === compact.page;
    frame.scrollTo(restore ? compact.left : 0, restore ? compact.top : 0);
    expand.focus({ preventScroll: true });
  }
  expand.onclick = () => (expanded.open ? expanded.close() : move(true));
  expanded.onclose = () => move(false);
  navigate(1);
}
for (const card of cards) {
  if (card.dataset.side === "live") setupReader(card);
  else showPage(card, card, 1);
}

if (dialog) {
  const compare = document.querySelector("#compare");
  const sheets = dialog.querySelector(".sheets");
  const input = dialog.querySelector("#page-number");
  const prev = dialog.querySelector("#previous");
  const next = dialog.querySelector("#next");
  const total = dialog.querySelector("#page-total");
  const frames = cards.map((card) =>
    sheets.querySelector('[data-side="' + card.dataset.side + '"] .page-image'),
  );
  let current = 1,
    pages = 1,
    revision = 0;

  function controls() {
    input.value = current;
    input.max = pages;
    prev.disabled = current <= 1;
    next.disabled = current >= pages;
  }

  async function go(page) {
    current = Math.min(pages, Math.max(1, Math.floor(page) || 1));
    controls();
    const token = ++revision;
    const counts = await Promise.all(
      cards.map((card, i) => showPage(card, frames[i], current)),
    );
    if (token !== revision) return;
    pages = Math.max(current, ...counts.filter(Boolean));
    total.textContent = counts.some(Boolean) ? "of " + pages : "";
    controls();
  }
  input.onchange = () => go(input.valueAsNumber);
  input.onkeydown = (e) => {
    if (e.key === "Enter") input.blur();
  };
  prev.onclick = () => go(current - 1);
  next.onclick = () => go(current + 1);
  const switches = dialog.querySelectorAll("[data-show]");
  function select(side) {
    sheets.dataset.visible = side;
    for (const button of switches)
      button.setAttribute("aria-pressed", String(button.dataset.show === side));
  }
  for (const button of switches)
    button.onclick = () => select(button.dataset.show);
  compare.hidden = false;
  compare.onclick = () => {
    select("live");
    dialog.showModal();
    go(1);
  };
  dialog.querySelector("#dismiss").onclick = () => dialog.close();
  dialog.onclose = () => {
    revision++;
    frames.forEach(clearPage);
  };
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
