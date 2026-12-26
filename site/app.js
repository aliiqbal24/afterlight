"use strict";
const $ = (id) => document.getElementById(id),
  nice = (v) => v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const local = (date, format = { month: "short", day: "numeric" }) =>
  new Date(date + "T12:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC",
    ...format,
  });
const week = (d) => local(d, { weekday: "long" });
const ranges = [
  ["panel", "Solar panel", "W", 20, 600, 10],
  ["capacity", "Battery capacity", "Wh", 100, 2000, 10],
  ["start", "Starting charge", "%", 0, 100, 1],
  ["draw", "Total draw", "W", 10, 500, 5],
  ["minutes", "Show length", "min", 15, 240, 1],
  ["reserve", "Keep in reserve", "%", 0, 50, 1],
  ["loss", "System loss", "%", 0, 60, 1],
  ["cloud", "Cloud buffer", "%", 0, 80, 1],
];
const kit = { ...Planner.defaults };
let selected = null,
  current,
  proof;
for (let [i, [key, label, unit, min, max, step]] of ranges.entries()) {
  let div = document.createElement("div");
  div.className = "setting";
  div.innerHTML =
    '<label for="' +
    key +
    '">' +
    label +
    ' <output id="' +
    key +
    'Val" for="' +
    key +
    '"></output></label><input id="' +
    key +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" value="' +
    kit[key] +
    '">';
  $(i < 5 ? "inputs" : "advanced").append(div);
  $(key).oninput = (e) => {
    kit[key] = Number(e.target.value);
    draw();
  };
}
for (const [i, p] of sun.points.entries())
  $("place").add(new Option(p.name, i));
$("place").value = String(
  Math.max(
    0,
    sun.points.findIndex((p) => p.name === "Los Angeles"),
  ),
);
$("place").onchange = () => {
  selected = null;
  draw();
};
$("reset").onclick = () => {
  Object.assign(kit, Planner.defaults);
  selected = null;
  draw();
};
$("print").onclick = () => window.print();
$("about").onclick = () => $("method").showModal();
$("days").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  selected = Number(b.dataset.day);
  draw();
  $("days").children[selected].focus({ preventScroll: true });
};
const metric = (label, value) =>
  '<div class="metric"><span>' + label + "</span><b>" + value + "</b></div>";
function draw() {
  const p = sun.points[Number($("place").value)],
    dates = Planner.evaluate(p, kit);
  for (let [key, label, unit, min, max] of ranges) {
    const input = $(key),
      out = $(key + "Val");
    input.value = kit[key];
    out.textContent = kit[key] + (unit === "%" ? "" : " ") + unit;
    input.style.setProperty(
      "--fill",
      (100 * (kit[key] - min)) / (max - min) + "%",
    );
    input.setAttribute("aria-valuetext", out.textContent);
  }
  const best = dates.reduce((a, b) =>
    b.cautious.margin > a.cautious.margin ? b : a,
  );
  if (selected === null) selected = best.i;
  const d = dates[selected],
    c = d.cautious,
    extra = c.runtime - kit.minutes,
    latest = d.runs[0];
  current = d;
  $("week").textContent =
    "Archive replay   ·   " +
    local(dates[0].date) +
    " – " +
    local(dates[4].date) +
    ", " +
    dates[4].date.slice(0, 4);
  $("days").innerHTML = dates
    .map(
      (n, i) =>
        '<button data-day="' +
        i +
        '" aria-pressed="' +
        (selected === i) +
        '"><small>' +
        local(n.date, { weekday: "short" }) +
        " " +
        Number(n.date.slice(-2)) +
        "</small><strong>" +
        nice(n.cautious.runtime) +
        ' <span>min</span></strong><i class="' +
        (n.cautious.fit ? "pass" : "fail") +
        '">' +
        (n.cautious.fit ? "Fits" : "Short") +
        "</i></button>",
    )
    .join("");
  $("outcome").innerHTML =
    '<div class="tag">Cautious plan &nbsp; / &nbsp; ' +
    local(d.date) +
    "</div><h2>" +
    week(d.date) +
    "<br>" +
    (c.fit ? "fits." : "falls short.") +
    '</h2><div class="margin">' +
    (extra < 0
      ? Math.abs(extra) + " min short"
      : extra === 0
        ? "Exact fit"
        : extra + " min spare") +
    "</div><p>" +
    nice(c.runtime) +
    " min available<br>for a " +
    kit.minutes +
    " min show</p>";
  paint(d);
  const possible = c.fit
    ? "Keep " +
      Math.ceil(c.kept - 1e-9) +
      " Wh in reserve. Check charge before setup."
    : d.possible
      ? "Start at " + d.pack + "% charge or more to close the gap."
      : "The battery is too small. Allow at least " +
        d.battery +
        " Wh at full charge.";
  $("explain").innerHTML =
    "<div><b>" +
    (c.fit ? "Before showtime" : "Change the plan") +
    "</b><p>" +
    possible +
    "</p></div>" +
    (!c.fit && d.possible
      ? '<button class="outline" id="fix">Try ' + d.pack + "% ↗</button>"
      : d.i !== best.i && best.cautious.fit
        ? '<button class="outline" id="switch">Try ' +
          week(best.date) +
          " ↗</button>"
        : "");
  if ($("fix"))
    $("fix").onclick = () => {
      kit.start = d.pack;
      draw();
      $("start").focus({ preventScroll: true });
    };
  if ($("switch"))
    $("switch").onclick = () => {
      selected = best.i;
      draw();
      $("days").children[selected].focus({ preventScroll: true });
    };
  $("ledger").innerHTML =
    '<div class="tag">Battery budget &nbsp; / &nbsp; Wh</div>' +
    metric("Morning charge", nice(c.initial)) +
    metric("Net solar gain", "+ " + nice(c.stored - c.initial)) +
    metric("Show + reserve", "− " + nice(c.required + c.kept)) +
    metric("Margin", (c.margin < 0 ? "− " : "+ ") + nice(Math.abs(c.margin))) +
    '<p class="note">Lowest of three Zeus runs, with a ' +
    kit.cloud +
    "% buffer. Latest run alone gives " +
    nice(latest.runtime) +
    " min.</p>";
  $("placeinfo").textContent =
    p.name +
    " · " +
    p.zone +
    " · grid " +
    p.cell.join(", ") +
    "°. Each curve shows one 24-hour forecast. The solid line is the lowest daily total. Click a run to inspect its source file.";
  $("provenance").innerHTML = sun.runs
    .map(
      (r, i) =>
        '<a target="_blank" rel="noopener" href="' +
        r.url +
        '"><span>' +
        local(r.issued.slice(0, 10)) +
        " · 12 UTC <small>" +
        (i === d.index ? "Lowest" : "") +
        "</small></span><b>" +
        nice(d.runs[i].flux) +
        " Wh/m² ↗</b></a>",
    )
    .join("");
  proof = Planner.audit(reference.points, stations, kit);
  $("score").innerHTML =
    "<table><thead><tr><th>Planning rule</th><th>Fits</th><th>False yes</th><th>Missed fits</th></tr></thead><tbody>" +
    [
      ["Latest alone", proof.latest],
      ["Cautious", proof.cautious],
    ]
      .map(
        ([name, s]) =>
          "<tr><td>" +
          name +
          "</td><td>" +
          s.yes +
          "</td><td>" +
          s.falseYes +
          "</td><td>" +
          s.falseNo +
          "</td></tr>",
      )
      .join("") +
    "</tbody></table>";
  $("context").textContent =
    proof.rows.length +
    " complete station days out of 35. Latest daily solar error averaged " +
    nice(proof.mae) +
    " Wh/m² in absolute terms. The results change with your kit. This small replay measures sunlight, not battery performance.";
  $("results").innerHTML =
    "<table><thead><tr><th>Site</th><th>Dec</th><th>Latest</th><th>Cautious</th><th>Observed*</th></tr></thead><tbody>" +
    proof.rows
      .map(
        (r) =>
          "<tr><td>" +
          r.name +
          "</td><td>" +
          r.date.slice(-2) +
          "</td>" +
          ["latest", "cautious", "observed"]
            .map(
              (s) =>
                '<td class="' +
                (r[s].fit ? "pass" : "") +
                '">' +
                r[s].runtime +
                "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    '</tbody></table><p class="note">*Minutes from measured sunlight. All three columns use the same battery model. The historical forecast runs were issued Dec 2–4 at 12 UTC.</p>';
}
$("csv").onclick = () => {
  const headings = [
    "station",
    "date",
    "latest_min",
    "cautious_min",
    "observed_light_min",
    "latest_Wh_m2",
    "observed_Wh_m2",
    ...Object.keys(kit),
  ];
  const lines = proof.rows.map((r) =>
    [
      r.name,
      r.date,
      r.latest.runtime,
      r.cautious.runtime,
      r.observed.runtime,
      r.latest.flux.toFixed(3),
      r.observed.flux,
      ...Object.values(kit),
    ].join(","),
  );
  const url = URL.createObjectURL(
    new Blob([[headings.join(","), ...lines].join("\r\n")], {
      type: "text/csv",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "afterlight-field-check.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
draw();
