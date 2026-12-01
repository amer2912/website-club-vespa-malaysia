/* =========================================================
   Vespa Club Malaysia: workshop directory (bengkel.html)
   The cards are plain HTML (built by scripts/build_bengkel.py);
   this only filters them by state and search text.
   ========================================================= */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const chips = $$(".wk-chip");
  const groups = $$(".wk-state");
  const q = $("#wk-q");
  if (!chips.length || !q) return;
  const total = $$(".wk-card").length;
  let state = "all";

  function apply() {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    let emptyPicked = false;
    groups.forEach((g) => {
      const cards = $$(".wk-card", g);
      let n = 0;
      cards.forEach((c) => {
        const hit = words.every((w) => c.dataset.search.includes(w));
        c.hidden = !hit;
        if (hit) n++;
      });
      const inState = state === "all" || g.dataset.state === state;
      if (!cards.length) {
        // A state with no workshops is shown only when picked, to invite suggestions.
        g.hidden = !(state !== "all" && inState);
        if (!g.hidden) emptyPicked = true;
      } else {
        g.hidden = !inState || n === 0;
      }
      if (inState) shown += n;
    });
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.state === state)));
    const none = $("[data-none]");
    if (none) none.hidden = state !== "all" || words.length > 0;
    const count = $("[data-count]");
    count.textContent = total && !emptyPicked ? `${shown} ${shown === 1 ? "workshop" : "workshops"} · ${shown} bengkel` : "";
    $("[data-nomatch]").hidden = !(total && shown === 0 && !emptyPicked);
  }

  function pick(s) {
    state = chips.some((c) => c.dataset.state === s) ? s : "all";
    apply();
    try { history.replaceState(null, "", state === "all" ? location.pathname + location.search : `#${state}`); } catch { /* file:// */ }
  }

  chips.forEach((c) => c.addEventListener("click", () => pick(c.dataset.state)));
  q.addEventListener("input", apply);
  pick(decodeURIComponent(location.hash.slice(1)) || "all");
})();
