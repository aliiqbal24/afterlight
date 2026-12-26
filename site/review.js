// Source text is always rendered as text, including imported JSON.
(() => {
  const samples = [...$("choices").querySelectorAll("button")];
  let ready = null;
  const pattern = /(?<![\w+.,-])\d{1,5}[ \t]?(?:Wh\b|W\b|%|minutes?\b|min\b)/gi;
  function clear(message = "") {
    ready = null;
    $("applynote").disabled = true;
    $("original").replaceChildren();
    $("matches").replaceChildren();
    $("decision").textContent = message;
    samples.forEach((b) => b.setAttribute("aria-pressed", "false"));
  }
  function show(entry, index = -1) {
    clear();
    $("paste").hidden = true;
    if (
      !entry ||
      entry.model !== "mradermacher/Affine-I-9B-GGUF" ||
      entry.revision !== "113b96c43e01f56a70f287094cd532447c21d94d" ||
      typeof entry.source !== "string" ||
      !entry.source.trim() ||
      entry.source.length > 1400 ||
      !entry.quotes
    )
      throw Error("Invalid local result");
    const { source, quotes } = entry;
    samples.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === index)),
    );
    const mentions = [...source.matchAll(pattern)],
      valid = new Set(),
      proposed = {},
      missing = [];
    for (const [key, label, unit, min, max, step] of ranges.slice(0, 5)) {
      const raw = quotes[key];
      const n = typeof raw === "string" ? Number.parseInt(raw, 10) : NaN;
      const suffix =
        typeof raw === "string" ? raw.replace(/^\d+\s*/, "").toLowerCase() : "";
      const ok =
        mentions.some((m) => m[0] === raw) &&
        n >= min &&
        n <= max &&
        (n - min) % step === 0 &&
        (unit === "min"
          ? ["min", "minute", "minutes"].includes(suffix)
          : unit.toLowerCase() === suffix);
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = ok ? raw : "Needs review";
      if (ok) {
        proposed[key] = n;
        valid.add(raw);
      } else {
        missing.push(label + " (" + unit + ")");
        dd.className = "fail";
      }
      $("matches").append(dt, dd);
    }
    let i = 0;
    for (let m of mentions) {
      if (!valid.has(m[0])) continue;
      $("original").append(source.slice(i, m.index));
      const mark = document.createElement("mark");
      mark.textContent = m[0];
      $("original").append(mark);
      i = m.index + m[0].length;
    }
    $("original").append(source.slice(i));
    if (missing.length) {
      $("decision").textContent =
        "Cannot apply. Confirm " +
        missing.join(", ") +
        " in the note and run extraction again.";
      return;
    }
    const p = sun.points[Number($("place").value)];
    const updated = Planner.evaluate(p, { ...kit, ...proposed })[selected];
    $("decision").textContent =
      p.name +
      " · " +
      local(updated.date) +
      " would give " +
      updated.cautious.runtime +
      " min for a " +
      proposed.minutes +
      " min show. Current reserve, loss and cloud buffer stay in place.";
    ready = proposed;
    $("applynote").disabled = false;
  }
  $("readnote").onclick = () => {
    show(intakes[0], 0);
    $("intake").showModal();
  };
  samples.forEach((button, i) => (button.onclick = () => show(intakes[i], i)));
  $("applynote").onclick = () => {
    if (!ready) return;
    Object.assign(kit, ready);
    draw();
    $("intake").close();
  };
  $("own").onclick = () => $("upload").click();
  $("upload").onchange = async () => {
    const f = $("upload").files[0];
    if (!f) return;
    try {
      if (f.size > 20000) throw Error();
      show(JSON.parse(await f.text()));
    } catch {
      clear("Choose a JSON result produced by tools/intake.py.");
    }
    $("upload").value = "";
  };
  if (window.localIntake) {
    $("mode").textContent="Paste a note for local Affine inference or inspect a saved example. Check the highlighted quantities before approving.";
    $("local").hidden = false;
    $("local").onclick = () => {
      clear();
      $("paste").hidden = false;
      $("request").focus();
    };
    $("extract").onclick = async () => {
      const note = $("request").value.trim();
      if (!note) return;
      clear("Reading locally on the CPU. This can take a few seconds.");
      $("extract").disabled = true;
      samples.forEach((b) => (b.disabled = true));
      $("own").disabled = true;
      $("local").disabled = true;
      try {
        const r = await fetch("/intake", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ note }),
        });
        if (!r.ok) throw Error();
        show(await r.json());
      } catch {
        clear(
          "No usable extraction. Check for quantities with units and try again.",
        );
      } finally {
        $("extract").disabled = false;
        samples.forEach((b) => (b.disabled = false));
        $("own").disabled = false;
        $("local").disabled = false;
      }
    };
  }
})();
