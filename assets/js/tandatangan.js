/* =========================================================
   Vespa Club Malaysia: sign a document (borang/tandatangan.html)
   Opened from the private link an AJK sent by WhatsApp.
   The secret code in the address is the key: no login.
   Rules (one signature per link, cancelled documents, valid
   signature) are enforced by the database (SQL 020).
   ========================================================= */
(() => {
  const cfg = window.VCM_SUPABASE || {};
  const D = window.VCMDoc;
  const $ = (s) => document.querySelector(s);
  const note = (text, kind = "info") => { const el = $("#sg-msg"); el.textContent = text || ""; el.className = `notice notice--${kind}`; el.hidden = !text; };
  const code = (new URLSearchParams(location.search).get("code") || "").toLowerCase();
  const done = () => { $("#sg-loading").hidden = true; };

  if (!/^[0-9a-f]{32}$/.test(code)) { done(); note("Pautan ini tidak lengkap. Buka semula pautan penuh yang dihantar kepada anda.", "error"); return; }
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient || !D) { done(); note("Sistem belum tersedia.", "error"); return; }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false } });

  // ---------- signature pad ----------
  const pad = $("#sg-pad");
  const ctx = pad.getContext("2d");
  let drawn = 0;
  let last = null;
  function sizePad() {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const w = pad.clientWidth || 320;
    const h = Math.round(Math.min(220, Math.max(150, w * 0.4)));
    const old = drawn ? pad.toDataURL("image/png") : null;
    pad.width = Math.round(w * ratio); pad.height = Math.round(h * ratio); pad.style.height = `${h}px`;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#0b2a5b";
    if (old) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, w, h); img.src = old; }
  }
  const pos = (e) => { const r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  pad.addEventListener("pointerdown", (e) => { e.preventDefault(); pad.setPointerCapture(e.pointerId); last = pos(e); ctx.beginPath(); ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); });
  pad.addEventListener("pointermove", (e) => {
    if (!last) return;
    e.preventDefault();
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    drawn += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  });
  const end = () => { last = null; };
  pad.addEventListener("pointerup", end); pad.addEventListener("pointercancel", end); pad.addEventListener("pointerleave", end);
  $("#sg-clear").addEventListener("click", () => { ctx.clearRect(0, 0, pad.width, pad.height); drawn = 0; });

  // Export a small PNG (max 700 px wide), cropped to the drawing.
  function exportSignature() {
    const { width: W, height: H } = pad;
    const px = ctx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
      if (px[(y * W + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    const m = 12; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W, x1 + m); y1 = Math.min(H, y1 + m);
    const scale = Math.min(1, 700 / (x1 - x0));
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round((x1 - x0) * scale)); out.height = Math.max(1, Math.round((y1 - y0) * scale));
    out.getContext("2d").drawImage(pad, x0, y0, x1 - x0, y1 - y0, 0, 0, out.width, out.height);
    return out.toDataURL("image/png");
  }

  // ---------- page ----------
  function show(doc) {
    $("#sg-doc").innerHTML = D.render(doc, "../");
    const me = doc.me || {};
    const signedByMe = !!me.signed_at;
    const canSign = !signedByMe && doc.status === "pending";
    $("#sg-form").hidden = !canSign;
    $("#sg-print-wrap").hidden = false;
    if (canSign) {
      $("#sg-title").textContent = `Tandatangan: ${me.label || "anda"}`;
      if (me.name && !$("#sg-name").value) $("#sg-name").value = me.name;
      const isRecipient = me.role === "recipient";
      $("#sg-ic-field").hidden = !(isRecipient || me.role === "organiser");
      $("#sg-agree-text").textContent = doc.doc_type === "agreement"
        ? `Saya telah membaca, memahami dan bersetuju dengan semua terma perjanjian ini, dan saya diberi kuasa untuk menandatanganinya ${me.role === "organiser" ? `bagi pihak ${doc.data?.organiser_name || "Penganjur"}` : "bagi pihak Kelab Vespa Malaysia"}.`
        : isRecipient
          ? `Saya mengaku telah menerima bayaran sebanyak RM ${D.money(doc.total_cents)} seperti butiran di atas.`
          : "Saya telah menyemak dan meluluskan bayaran ini.";
      requestAnimationFrame(sizePad);
    }
    if (doc.status === "cancelled") note("Dokumen ini telah dibatalkan oleh AJK. Tiada tandatangan diperlukan.", "warn");
    else if (signedByMe && doc.status === "completed") note(`Terima kasih, ${me.signed_name || ""}. Semua pihak telah menandatangani. Anda boleh cetak atau simpan dokumen ini sebagai PDF.`, "success");
    else if (signedByMe) note(`Terima kasih, ${me.signed_name || ""}. Tandatangan anda telah direkodkan. Dokumen akan lengkap selepas pihak lain menandatangani.`, "success");
    else note("");
  }

  let resizeTimer;
  window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (!$("#sg-form").hidden) sizePad(); }, 150); });
  $("#sg-print").addEventListener("click", () => window.print());

  $("#sg-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#sg-name").value.trim();
    if (name.length < 3) { note("Sila taip nama penuh anda.", "error"); $("#sg-name").focus(); return; }
    if (drawn < 30) { note("Sila lukis tandatangan anda di dalam kotak.", "error"); return; }
    if (!$("#sg-agree").checked) { note("Sila tandakan kotak pengesahan.", "error"); return; }
    const sig = exportSignature();
    if (!sig) { note("Sila lukis tandatangan anda di dalam kotak.", "error"); return; }
    const btn = $("#sg-submit");
    btn.disabled = true; btn.textContent = "Menghantar…";
    const { data, error } = await sb.rpc("doc_sign", { p_code: code, p_name: name, p_ic: $("#sg-ic").value.trim(), p_signature: sig });
    btn.disabled = false; btn.textContent = "Hantar tandatangan";
    if (error) {
      const msg = /Already signed/.test(error.message) ? "Pautan ini sudah ditandatangani."
        : /cancelled/.test(error.message) ? "Dokumen ini telah dibatalkan."
        : /draw your signature/.test(error.message) ? "Tandatangan terlalu kecil atau kosong. Sila lukis semula."
        : /full name/.test(error.message) ? "Sila taip nama penuh anda."
        : `Tidak berjaya dihantar: ${error.message}`;
      note(msg, "error");
      return;
    }
    show(data);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  (async () => {
    const { data, error } = await sb.rpc("doc_for_signer", { p_code: code });
    done();
    if (error || !data) { note("Dokumen tidak dijumpai. Semak semula pautan yang dihantar kepada anda.", "error"); return; }
    show(data);
  })();
})();
