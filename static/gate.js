const dust = document.querySelector(".dual-gate #dust");
for (let i = 1; i <= 156; i++) {
  const point = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "circle",
  );
  point.setAttribute("cx", 301 + Math.sin(i * 53) * (i % 82));
  point.setAttribute("cy", 54 + ((i * 79) % 339));
  point.setAttribute("r", 0.35 + (i % 4) / 4);
  dust.append(point);
}

function comparison(dialog) {
  const pages = dialog.querySelectorAll("img");
  const before = dialog.querySelector(".previous");
  const after = dialog.querySelector(".following");
  let page;
  function load(n) {
    page = n;
    dialog.querySelector(".trial-paging span").textContent =
      "Page " + n + " of 3";
    before.disabled = n === 1;
    after.disabled = n === 3;
    pages[0].hidden = n === 3;
    dialog.querySelector(".trial-panes p").hidden = n !== 3;
    for (const [i, img] of pages.entries()) {
      if (!img.hidden)
        img.src = "/design/guides/v" + (i + 1) + "-" + n + ".png";
      img.alt = (i ? "Sunday draft" : "Saturday live") + ", page " + n;
    }
  }
  before.onclick = () => load(page - 1);
  after.onclick = () => load(page + 1);
  return () => {
    load(1);
    dialog.showModal();
  };
}

function trial(root) {
  const get = (sel) => root.querySelector(sel);
  const pdf = root.dataset.kind === "pdf";
  const dialog = get("dialog");
  const day = get("select");
  const next = get(".advance");
  const compare = get(".compare-sample");
  const reset = get(".reset");
  const steps = {
    start: [
      0,
      pdf ? "Stage replacement PDF" : "Change to Sunday",
      pdf
        ? "Compare the sample pages, then stage Sunday as a private replacement."
        : "Edit the heading in index.html. The live site still says Saturday.",
      pdf ? "staged" : "edited",
    ],
    edited: [
      0,
      "Save as private draft",
      "Sunday is an unsaved preview. Save it to start review.",
      "staged",
    ],
    staged: [
      1,
      "Try Publish",
      "Private v2 needs approval. See what happens if you publish now.",
      "blocked",
    ],
    blocked: [
      1,
      pdf ? "Review PDF" : "Mark as reviewed",
      "Blocked: This version hasn’t been approved. Saturday stayed live.",
      "reviewed",
    ],
    reviewed: [
      2,
      "Approve v2",
      pdf
        ? "You reviewed Sunday. Approve only that version."
        : "You reviewed Sunday. Approval covers every file and path.",
      "approved",
    ],
    approved: [
      3,
      "Publish v2",
      "Approved v2 · Sunday is still private. Readers still get Saturday.",
      "published",
    ],
    published: [
      4,
      "Start again",
      "Published v2 · Open the same sample link to see Sunday.",
      "start",
    ],
  };
  function render(state) {
    root.dataset.state = state;
    const [step, label, message] = steps[state];
    const done = state === "published";
    const staged = step > 0;
    next.textContent = label;
    get(".verdict").textContent = message;
    get(".reader-side .mini-heading span").textContent = done ? "v2" : "v1";
    get(".team-side .mini-heading b").textContent = done
      ? "Published copy"
      : "Private draft";
    get(".team-side .mini-heading span").textContent = staged
      ? "v2"
      : "Preview";
    root.querySelectorAll(".trial-progress span").forEach((item, i) => {
      item.classList.toggle("complete", i < step);
      if (i === step) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    });
    if (pdf) {
      const img = get(".reader-side img");
      img.src = done ? "/design/guides/v2-1.png" : "/design/guides/v1-1.png";
      img.alt = (done ? "Sunday" : "Saturday") + ", live PDF page 1";
      compare.disabled = done;
    } else {
      day.value = state === "start" ? "Saturday" : "Sunday";
      day.disabled = staged;
      get(".team-side strong").textContent = day.value;
      get(".reader-side strong").textContent = done ? "Sunday" : "Saturday";
    }
  }
  if (pdf) compare.onclick = comparison(dialog);
  else day.onchange = () => render(day.value === "Sunday" ? "edited" : "start");
  function showGuide(version, draft = false) {
    const reader = get(".sample-reader");
    reader.querySelector("strong").textContent = (draft ? "Private draft" : "Live now") + " · v" + version;
    const pages = reader.querySelector(".sample-pages");
    pages.replaceChildren();
    for (let i = 1; i <= version + 1; i++) {
      const img = new Image();
      img.alt = (version === 1 ? "Saturday" : "Sunday") + ", page " + i;
      img.src = "/design/guides/v" + version + "-" + i + ".png";
      pages.append(img);
    }
    reader.showModal();
    reader.scrollTop = 0;
  }
  next.onclick = () => {
    if (pdf && root.dataset.state === "blocked") showGuide(2, true);
    render(steps[root.dataset.state][3]);
  };
  reset.onclick = () => render("start");
  get(".close-trial").onclick = () => dialog.close();
  get(".sampleLink").onclick = () => {
    const done = root.dataset.state === "published";
    if (pdf) return showGuide(done ? 2 : 1);
    dialog.querySelector("strong").textContent = done ? "Sunday" : "Saturday";
    dialog.showModal();
  };
  render("start");
}
document.querySelectorAll(".trial").forEach(trial);
