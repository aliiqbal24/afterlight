/* All fluxes are hourly means. All battery quantities are battery-side Wh. */
const Planner = (() => {
  const defaults = {
    panel: 160,
    capacity: 540,
    start: 10,
    draw: 150,
    minutes: 102,
    reserve: 15,
    loss: 25,
    cloud: 20,
  };
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  function run(flux, k, cloud = 0) {
    const wh = (flux / 1000) * k.panel * (1 - k.loss / 100) * (1 - cloud / 100);
    const initial = (k.capacity * k.start) / 100,
      kept = (k.capacity * k.reserve) / 100;
    const stored = Math.min(k.capacity, initial + wh);
    const available = Math.max(0, stored - kept);
    const runtime = Math.floor((available * 60) / k.draw + 1e-9);
    const required = (k.minutes * k.draw) / 60;
    const margin = stored - kept - required;
    return {
      flux,
      wh,
      initial,
      stored,
      available,
      runtime,
      required,
      kept,
      margin,
      fit: margin >= -1e-9,
    };
  }
  function evaluate(p, k) {
    return p.dates.map((date, i) => {
      const hours = p.series.map((s) => s.slice(24 * i, 24 * i + 24));
      const runs = hours.map((h) => run(sum(h), k));
      const low = Math.min(...runs.map((r) => r.flux));
      const index = runs.findIndex((r) => r.flux === low);
      const cautious = run(low, k, k.cloud);
      const reserveTarget = cautious.required + cautious.kept;
      const possible = reserveTarget <= k.capacity + 1e-9;
      return {
        date,
        i,
        hours,
        runs,
        index,
        cautious,
        possible,
        pack: possible
          ? Math.max(
              0,
              Math.ceil(
                (100 * (reserveTarget - cautious.wh)) / k.capacity - 1e-9,
              ),
            )
          : null,
        battery: Math.ceil(cautious.required / (1 - k.reserve / 100) - 1e-9),
      };
    });
  }
  function audit(points, stations, k) {
    const rows = [];
    for (let station of stations) {
      const point = points.find((p) => p.name === station.name);
      for (let d of evaluate(point, k)) {
        const [reading, count] = station.obs[d.date];
        if (count !== 1440 || reading == null) continue;
        const observed = run(reading, k);
        rows.push({
          name: point.name,
          date: d.date,
          observed,
          latest: d.runs[0],
          cautious: d.cautious,
        });
      }
    }
    function score(key) {
      const stats = { yes: 0, falseYes: 0, falseNo: 0, hits: 0 };
      for (let r of rows) {
        if (r[key].fit) stats.yes++;
        if (r[key].fit && !r.observed.fit) stats.falseYes++;
        if (!r[key].fit && r.observed.fit) stats.falseNo++;
        if (r[key].fit && r.observed.fit) stats.hits++;
      }
      return stats;
    }
    return {
      rows,
      latest: score("latest"),
      cautious: score("cautious"),
      mae:
        sum(rows.map((r) => Math.abs(r.observed.flux - r.latest.flux))) /
        rows.length,
    };
  }
  return { defaults, run, evaluate, audit };
})();
if (typeof module !== "undefined") module.exports = Planner;
