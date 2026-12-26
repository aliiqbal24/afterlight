const test = require("node:test"),
  assert = require("node:assert/strict");
global.window = global;
["sun", "reference", "stations"].forEach((name) =>
  require("../site/" + name + ".js"),
);
const P = require("../site/planner.js"),
  k = P.defaults;
test("No negative runtime, no battery overflow, exact fit accepted", () => {
  assert.equal(P.run(0, k).runtime, 0);
  assert.equal(P.run(10000, k).stored, k.capacity);
  assert.equal(
    P.run(0, { ...k, capacity: 300, start: 100, reserve: 15 }).fit,
    true,
  );
});
test("All days and curves are complete and correctly ordered", () => {
  for (let bundle of [sun, reference]) {
    assert.equal(bundle.runs.length, 3);
    assert.equal(
      new Date(bundle.runs[0].issued) - new Date(bundle.runs[2].issued),
      172800000,
    );
    for (let p of bundle.points) {
      assert.equal(p.series.length, 3);
      p.series.forEach((r) =>
        assert.ok(
          r.length === 120 && r.every((x) => Number.isFinite(x) && x >= 0),
        ),
      );
      for (let d of P.evaluate(p, k)) {
        assert.ok(d.runs.every((r) => r.runtime >= d.cautious.runtime));
        if (d.possible && !d.cautious.fit) {
          assert.ok(P.evaluate(p, { ...k, start: d.pack })[d.i].cautious.fit);
          assert.ok(
            !P.evaluate(p, { ...k, start: d.pack - 1 })[d.i].cautious.fit,
          );
        }
      }
    }
  }
});
test("December LA example and cap guard", (t) => {
  if (!sun.runs[0].issued.startsWith("2026-12-19"))
    return t.skip("Refreshed snapshot");
  const la = sun.points.find((p) => p.name === "Los Angeles");
  const [s, m] = P.evaluate(la, k);
  assert.deepEqual(
    [s.cautious.runtime, m.runs[0].runtime, m.cautious.runtime, m.pack],
    [116, 136, 81, 20],
  );
  const tooSmall = P.evaluate(la, { ...k, capacity: 100 })[0];
  assert.equal(tooSmall.pack, null);
  assert.equal(tooSmall.battery, 300);
});
test("Independent comparison excludes incomplete days and scores both errors", () => {
  const a = P.audit(reference.points, stations, k);
  assert.equal(a.rows.length, 30);
  assert.deepEqual(
    [
      a.latest.falseYes,
      a.latest.falseNo,
      a.cautious.falseYes,
      a.cautious.falseNo,
    ],
    [2, 1, 0, 8],
  );
  assert.ok(Math.abs(a.mae - 524.586) < 0.01);
  for (const { name, date } of a.rows)
    assert.equal(stations.find((p) => p.name === name).obs[date][1], 1440);
});
test('Stored Affine output stays grounded in original notes, including a missing capacity',()=>{
  require('../site/intakes.js');
  const fs=require('node:fs'),path=require('node:path');
  const dir=path.join(__dirname,'..','notes');
  const files=fs.readdirSync(dir).filter(n=>n.endsWith('.txt')).sort();
  assert.equal(intakes.length,3);
  for(let [i,row] of intakes.entries()){
    assert.equal(row.source,fs.readFileSync(path.join(dir,files[i]),'utf8').trim());
    for(let quote of Object.values(row.quotes))assert.ok(quote==='unknown'||row.source.includes(quote));
  }
  assert.equal(intakes[0].quotes.draw,'150 W');
  assert.equal(intakes[1].quotes.draw,'110 W');
  assert.equal(intakes[2].quotes.capacity,'unknown');
});
