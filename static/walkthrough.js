const get = (id) => document.getElementById(id);
// A fixed pair of one-page samples. No project, upload or publishing requests.
const tour = document.querySelector(".walkthrough");
const canvas = get("canvas");
const action = PermaroFlyer.toolbar(get("edit-actions"));
const saveLabel = action.textContent;
const example = get("example");
const days = [
  { title: "Community Walk: Saturday", date: "2026-03-14" },
  { title: "Community Walk: Sunday", date: "2026-03-15" },
].map((day) => ({
  ...day,
  body: "Meet by the river at 9 am. All walking speeds are welcome.",
}));
const steps = {
  edit: [
    1,
    "Quick Edit",
    "Live copy · v1",
    "Move the walk to Sunday",
    "Select the highlighted date on the flyer and choose Sunday. The title changes with it.",
    saveLabel,
    "saved",
  ],
  changed: [
    1,
    "Quick Edit",
    "Unsaved changes",
    "Save a private draft",
    "The walk is set for Sunday, 15 March. Saving creates v2. Readers still get Saturday.",
    saveLabel,
    "saved",
  ],
  saved: [
    2,
    "Private draft · v2",
    "Needs review",
    "Try publishing v2",
    "This draft has no approval yet. Try publishing to see what happens to the link.",
    "Try publishing",
    "blocked",
  ],
  blocked: [
    2,
    "Private draft · v2",
    "Blocked",
    "Publish blocked",
    "This version hasn’t been approved. Saturday stayed live. Preview the live copy below.",
    "Compare with live",
    "compare",
  ],
  compare: [
    3,
    "Compare versions",
    "Needs review",
    "Compare the dates",
    "Saturday is live. The private draft moves the walk to Sunday, 15 March. Review the exact draft next.",
    "Review draft",
    "review",
  ],
  review: [
    3,
    "Private draft · v2",
    "In review",
    "Review the Sunday flyer",
    "Check the date and meeting time. Approving v2 leaves Saturday live.",
    "Approve v2",
    "approved",
  ],
  approved: [
    4,
    "Private draft · v2",
    "Approved",
    "Approved, not live yet",
    "Saturday is still live. Publish v2 to switch the same link to Sunday.",
    "Publish v2",
    "published",
  ],
  published: [
    4,
    "Live now · v2",
    "Published",
    "Sunday is live",
    "Preview the flyer again. The same link now gives readers Sunday, 15 March.",
    "Start again",
    "edit",
  ],
};
let state;
tour.hidden = false;
function flyer(host, day) {
  PermaroFlyer.draw(host, days[day]);
  host.querySelector(".foot span:last-child").textContent = "01 / 01";
}
function switchSide(side) {
  tour.querySelector(".flyers").dataset.showing = side;
  for (const button of tour.querySelectorAll("[data-show]"))
    button.setAttribute("aria-pressed", String(button.dataset.show === side));
}
function setState(next) {
  state = next;
  const [index, mode, badge, heading, help, label] = steps[next];
  const editing = next === "edit" || next === "changed";
  const published = next === "published";
  const comparing = next === "compare";
  const day = next === "edit" ? 0 : 1;
  tour.dataset.state = next;
  get("tour-mode").textContent = mode;
  get("tour-state").textContent = badge;
  get("step-name").textContent = "Step " + index + " of 4";
  tour.querySelector("progress").value = index;
  get("tour-heading").textContent = heading;
  get("tour-help").textContent = help;
  action.textContent = label;
  action.disabled = next === "edit";
  example.hidden = next !== "edit";
  get("cancel").hidden = next !== "changed";
  get("tour-version").textContent = published ? "v2" : "v1";
  get("live-title").textContent = days[Number(published)].title;
  switchSide("draft");
  if (comparing) flyer(get("original"), 0);
  flyer(canvas, day);
  if (editing) {
    const zone = canvas.querySelector('[data-key="date"]');
    zone.classList.add("selected");
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Flyer date");
    select.add(new Option("Saturday, 14 March 2026", "0"));
    select.add(new Option("Sunday, 15 March 2026", "1"));
    select.value = String(day);
    zone.replaceChildren(select);
    select.onchange = () => {
      setState(select.value === "1" ? "changed" : "edit");
      canvas.querySelector("select").focus({ preventScroll: true });
    };
  }
}
PermaroFlyer.bindExample(example, () => {
  setState("changed");
  action.focus({ preventScroll: true });
});
action.onclick = () => {
  setState(steps[state][6]);
  if (state === "edit") canvas.querySelector("select").focus();
};
get("cancel").onclick = () => {
  setState("edit");
  canvas.querySelector("select").focus();
};
get("demo").querySelector(".reset").onclick = () => setState("edit");
for (const button of tour.querySelectorAll("[data-show]"))
  button.onclick = () => switchSide(button.dataset.show);
tour.querySelector(".sampleLink").onclick = () => {
  flyer(get("sample-flyer"), Number(state === "published"));
  tour.querySelector(".sample-reader").showModal();
};
setState("edit");
