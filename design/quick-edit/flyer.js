// The Quick Edit canvas is shared by the editor and the public sample.
window.PermaroFlyer = (() => {
  const sheet = document.createElement("template");
  sheet.innerHTML = `
      <div class="paper">
        <div class="mast">
          <span>FIELD NOTES &nbsp; / &nbsp; CITY TRAILS</span
          ><span>WALK 03</span>
        </div>
        <div class="zone" data-key="title"></div>
        <div class="zone" data-key="date"></div>
        <svg
          class="land"
          viewBox="0 0 500 240"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path fill="#ffdb9f" d="M0 0h500v240H0z" />
          <circle cx="339" cy="96" r="69" fill="#fb784d" />
          <path
            fill="#d48352"
            d="m0 116 44-15 98-53 29 18 15-2 88 54 26-8 18 5 100-54 82-14v158H0z"
          />
          <path
            fill="#a45639"
            d="m0 153 62-42 73-16 93 43 77-25 73 20 122-50v99H0z"
          />
          <path
            fill="#335352"
            d="M0 109 115 151 183 139 237 169 390 129 457 133 500 107V240H0Z"
          />
          <path
            fill="#142f32"
            d="M0 152 168 194 238 173 364 178 500 144V240H0Z"
          />
          <path
            fill="#f7d99a"
            d="M133 240Q147 220 225 210C336 194 286 181 263 174Q378 196 265 217L218 240"
          />
          <g stroke="#142f32" stroke-width="2.5" fill="none">
            <path d="M189 36q12-2 17 7 3-11 14-14M224 52q9-4 14 4 2-9 12-11" />
          </g>
          <g class="trees" fill="#122c2c"></g>
        </svg>
        <div class="zone" data-key="body"></div>
        <div class="foot">
          <span>RIVERSIDE WALKING CLUB</span><span>01 / 02</span>
        </div>
      </div>
    `;
  function draw(host, data, n = 1) {
    const node = (
      n === 1 ? sheet : document.getElementById("route")
    ).content.cloneNode(true);
    host.replaceChildren(node);
    host.scrollTop = 0;
    if (n === 2) return;
    let trees = "";
    for (let i = 0; i < 40; i++) {
      const x = i < 20 ? i * 6 : 385 + 6 * (i - 20),
        y = 203 + 14 * Math.cos(i * 7),
        h = (1 - Math.min(x, 500 - x) / 175) * (70 + 45 * Math.cos(i * 11));
      trees +=
        '<path d="M' +
        x +
        " " +
        y +
        "l-13 0 7 -18 -4 0 7 -18 -3 0 6 -" +
        h +
        " 6 " +
        h +
        ' -3 0 7 18 -4 0 7 18Z"/>';
    }
    host.querySelector(".trees").innerHTML = trees;
    updateSheet(host, data);
  }
  function updateSheet(host, data) {
    for (const zone of host.querySelectorAll(".zone")) {
      const key = zone.dataset.key;
      zone.textContent =
        key === "date" && data.date
          ? new Date(data.date + "T12:00:00").toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })
          : data[key] || "…";
      if (key === "title") {
        zone.style.fontSize = "9.4cqw";
        zone.style.textWrap = "wrap";
      }
      if (key !== "date") {
        const max =
          host.querySelector(".paper").offsetHeight *
          (key === "title" ? 0.174 : 0.14);
        let size = key === "title" ? 9.4 : 3.6;
        while (zone.offsetHeight > max && size > 2.2) {
          size -= 0.2;
          zone.style.fontSize = size + "cqw";
        }
      }
    }
  }

  function bindExample(button, apply) {
    button.textContent = "Use Sunday example ↗";
    button.onclick = () =>
      apply({ title: "Community Walk: Sunday", date: "2026-03-15" });
  }
  function toolbar(host, submit = false) {
    const save = document.createElement("button");
    save.id = submit ? "save" : "advance";
    save.className = "primary";
    save.type = submit ? "submit" : "button";
    save.textContent = "Save as new draft";
    const cancel = document.createElement("button");
    cancel.id = "cancel";
    cancel.type = "button";
    cancel.className = "quiet";
    cancel.textContent = "Cancel";
    host.replaceChildren(save, cancel);
    return save;
  }
  return { draw, updateSheet, bindExample, toolbar };
})();
