/* =========================================================
   Vespa Club Malaysia: view an invoice or receipt
   (borang/lihat.html?code=...). The private code in the
   address is the key; no login. Read-only.
   ========================================================= */
(() => {
  const cfg = window.VCM_SUPABASE || {};
  const D = window.VCMDoc;
  const $ = (s) => document.querySelector(s);
  const note = (text, kind = "info") => { const el = $("#lv-msg"); el.textContent = text || ""; el.className = `notice notice--${kind} no-print`; el.hidden = !text; };
  const code = (new URLSearchParams(location.search).get("code") || "").toLowerCase();
  const done = () => { $("#lv-loading").hidden = true; };
  if (!/^[0-9a-f]{32}$/.test(code)) { done(); note("Pautan ini tidak lengkap. Buka semula pautan penuh yang dihantar kepada anda.", "error"); return; }
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient || !D) { done(); note("Sistem belum tersedia.", "error"); return; }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false } });
  $("#lv-print").addEventListener("click", () => window.print());
  (async () => {
    const { data, error } = await sb.rpc("doc_public", { p_code: code });
    done();
    if (error || !data) { note("Dokumen tidak dijumpai. Semak semula pautan yang dihantar kepada anda.", "error"); return; }
    document.title = `${data.doc_no} | Kelab Vespa Malaysia`;
    $("#lv-doc").innerHTML = D.render(data, "../");
    $("#lv-print-wrap").hidden = false;
    if (data.status === "cancelled") note("Dokumen ini telah dibatalkan oleh Kelab Vespa Malaysia.", "warn");
  })();
})();
