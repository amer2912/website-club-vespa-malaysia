/* =========================================================
   Vespa Club Malaysia: AJK forms (ahli/borang.html)
   Payment vouchers: fill in, get one private signing link per
   person (Checker, recipient), send by WhatsApp, track and print.
   Access is enforced by the database (SQL 007 + 020).
   ========================================================= */
(() => {
  const cfg = window.VCM_SUPABASE || {};
  const D = window.VCMDoc;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const note = (el, text, kind = "info") => { el.textContent = text || ""; el.className = `notice notice--${kind}${el.classList.contains("no-print") ? " no-print" : ""}`; el.hidden = !text; };
  const view = (id) => ["bv-loading", "bv-denied", "bv-main"].forEach((v) => { $(`#${v}`).hidden = v !== id; });
  const deny = (t, x) => { $("#bv-denied-title").textContent = t; $("#bv-denied-text").textContent = x; view("bv-denied"); };
  const todayMYT = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
  const orNull = (v) => { const t = String(v ?? "").trim(); return t === "" ? null : t; };
  // Club office bearers who may approve payments (Minit Bil. 3/2026). Phones are typed per voucher.
  const CHECKERS = [
    { name: "Mohd Fyrdous Bin Hamdan", title: "Pengerusi" },
    { name: "Mohd Amirruddin Bin Mohd Zakaria", title: "Setiausaha" },
    { name: "Raymond See Teong Hooi", title: "Penolong Bendahari" },
  ];
  const signUrl = (code) => new URL(`../borang/tandatangan.html?code=${code}`, location.href).href;
  const waNumber = (p) => { let d = String(p || "").replace(/\D/g, ""); if (!d) return ""; if (d.startsWith("0")) d = `6${d}`; else if (!d.startsWith("6")) d = `60${d}`; return d; };

  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient || !D) { deny("Belum disambungkan", "Sistem ahli belum disambungkan."); return; }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });

  let docs = [];
  let signers = [];
  let isEditor = false;
  let openId = null;

  async function init() {
    const { data } = await sb.auth.getSession();
    if (!data.session) { deny("Sila log masuk", "Log masuk di portal ahli dengan emel AJK dahulu."); return; }
    const r = await sb.rpc("my_admin_role");
    const role = r.error ? null : r.data;
    if (!role) { deny("AJK sahaja", "Akaun anda tiada akses AJK. Minta Setiausaha tambah emel anda dalam senarai admin."); return; }
    isEditor = role === "editor";
    document.querySelectorAll(".editor-only").forEach((el) => { el.hidden = !isEditor; });
    view("bv-main");
    await load();
  }

  async function load() {
    const [a, b] = await Promise.all([
      sb.from("documents").select("*").order("created_at", { ascending: false }),
      sb.from("document_signers").select("id, document_id, position, role, label, name, title, phone, code, signed_name, signed_at").order("position"),
    ]);
    if (a.error) {
      note($("#bv-msg"), /documents/.test(a.error.message) ? "Jadual borang belum dicipta. Jalankan supabase/migrations/020_documents_vouchers.sql dalam Supabase SQL Editor." : `Tidak dapat memuatkan: ${a.error.message}`, "error");
      return;
    }
    docs = a.data || [];
    signers = b.data || [];
    const programs = [...new Set(docs.map((d) => d.data?.program).filter(Boolean))];
    $("#nv-programs").innerHTML = programs.map((p) => `<option value="${esc(p)}">`).join("");
    render();
  }

  const signersOf = (id) => signers.filter((s) => s.document_id === id);

  function render() {
    const q = $("#bv-search").value.trim().toLowerCase();
    const st = $("#bv-status").value;
    const list = docs.filter((d) => (st === "all" || d.status === st)
      && (!q || [d.doc_no, d.title, d.data?.payee_name, d.data?.program, d.data?.purpose].join(" ").toLowerCase().includes(q)));
    $("#bv-rows").innerHTML = list.length ? list.map((d) => {
      const ss = signersOf(d.id);
      const signed = ss.filter((s) => s.signed_at).length;
      const [label, cls] = D.STATUS[d.status] || D.STATUS.pending;
      return `<tr>
        <td style="white-space:nowrap"><strong>${esc(d.doc_no)}</strong></td>
        <td>${esc(D.fmtDate(d.created_at))}</td>
        <td>${esc(d.data?.payee_name || "")}</td>
        <td>${esc([d.data?.program, d.data?.purpose].filter(Boolean).join(" · "))}</td>
        <td class="num" style="text-align:right">RM ${D.money(d.total_cents)}</td>
        <td>${ss.map((s) => `<span title="${esc(s.label)}">${s.signed_at ? "✅" : "⏳"} ${esc(s.role === "checker" ? "Checker" : s.role === "recipient" ? "Penerima" : s.label)}</span>`).join("<br>")}<br><span class="muted">${signed}/${ss.length}</span></td>
        <td><span class="pill ${cls}">${label}</span></td>
        <td><button class="btn btn--line btn--small" type="button" data-open="${d.id}">Buka</button></td>
      </tr>`;
    }).join("") : `<tr><td colspan="8" class="muted">${docs.length ? "Tiada padanan." : "Belum ada baucar. Klik “+ Baucar bayaran baharu”."}</td></tr>`;
    const active = docs.filter((d) => d.status !== "cancelled");
    const sum = active.reduce((t, d) => t + d.total_cents, 0);
    $("#bv-total").textContent = docs.length
      ? `${active.length} baucar aktif · Jumlah RM ${D.money(sum)} · Menunggu tandatangan: ${docs.filter((d) => d.status === "pending").length}`
      : "";
  }

  // ---------- new voucher ----------
  function itemRow(desc = "", amount = "") {
    const div = document.createElement("div");
    div.className = "form-row nv-item";
    div.style.gridTemplateColumns = "1fr 160px auto";
    div.innerHTML = `<div class="field"><label>Butiran</label><input class="nv-desc" maxlength="200" value="${esc(desc)}" placeholder="cth. Persembahan live band 9.00 malam"></div>
      <div class="field"><label>Amaun (RM)</label><input class="nv-amt" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(amount)}"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="link-btn nv-del" aria-label="Buang baris">Buang</button></div>`;
    return div;
  }
  const cents = (v) => Math.round(Number(String(v).replace(/,/g, "")) * 100);
  function updateSum() {
    const sum = [...document.querySelectorAll(".nv-amt")].reduce((t, el) => t + (cents(el.value) || 0), 0);
    $("#nv-sum").textContent = `Jumlah: RM ${D.money(sum)}`;
  }
  function openNew() {
    $("#new-form").reset();
    $("#nv-items").innerHTML = "";
    $("#nv-items").append(itemRow());
    $("#nv-paid").value = todayMYT();
    $("#nv-checker").innerHTML = CHECKERS.map((c, i) => `<option value="${i}">${esc(c.title)}: ${esc(c.name)}</option>`).join("") + `<option value="other">Lain-lain…</option>`;
    $("#nv-checker-other").hidden = true;
    note($("#nv-msg"), "");
    updateSum();
    $("#new-dialog").showModal();
  }
  $("#bv-new").addEventListener("click", openNew);
  $("#nv-cancel").addEventListener("click", () => $("#new-dialog").close());
  $("#nv-add").addEventListener("click", () => { $("#nv-items").append(itemRow()); });
  $("#nv-items").addEventListener("input", updateSum);
  $("#nv-items").addEventListener("click", (e) => {
    if (!e.target.closest(".nv-del")) return;
    if (document.querySelectorAll(".nv-item").length > 1) e.target.closest(".nv-item").remove();
    updateSum();
  });
  $("#nv-checker").addEventListener("change", () => { $("#nv-checker-other").hidden = $("#nv-checker").value !== "other"; });

  $("#new-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#nv-msg");
    const payee = $("#nv-payee").value.trim();
    if (!payee) { note(msg, "Isi nama penerima.", "error"); $("#nv-payee").focus(); return; }
    const items = [...document.querySelectorAll(".nv-item")].map((r) => ({ description: $(".nv-desc", r).value.trim(), amount_cents: cents($(".nv-amt", r).value) }))
      .filter((it) => it.description || it.amount_cents);
    if (!items.length) { note(msg, "Tambah sekurang-kurangnya satu butiran dengan amaun.", "error"); return; }
    if (items.some((it) => !it.description || !(it.amount_cents > 0))) { note(msg, "Setiap baris perlu ada butiran dan amaun lebih daripada RM0.", "error"); return; }
    let checker;
    if ($("#nv-checker").value === "other") {
      const n = $("#nv-checker-name").value.trim();
      if (!n) { note(msg, "Isi nama Checker.", "error"); return; }
      checker = { name: n, title: $("#nv-checker-title").value.trim() };
    } else checker = CHECKERS[Number($("#nv-checker").value)];
    const data = {
      payee_name: payee, payee_ic: orNull($("#nv-ic").value), payee_phone: orNull($("#nv-phone").value),
      payee_bank: orNull($("#nv-bank").value), payee_account: orNull($("#nv-account").value),
      program: orNull($("#nv-program").value), purpose: orNull($("#nv-purpose").value), items,
      method: $("#nv-method").value, paid_on: orNull($("#nv-paid").value), payment_ref: orNull($("#nv-ref").value), notes: orNull($("#nv-notes").value),
    };
    const signerList = [
      { role: "checker", label: "Disemak & diluluskan oleh (Checker)", name: checker.name, title: orNull(checker.title), phone: orNull($("#nv-checker-phone").value) },
      { role: "recipient", label: "Diterima oleh (Penerima)", name: payee, title: null, phone: data.payee_phone },
    ];
    const title = [data.program, data.purpose || payee].filter(Boolean).join(": ").slice(0, 200) || payee;
    const btn = $("#nv-save");
    btn.disabled = true;
    const { data: id, error } = await sb.rpc("admin_doc_create", { p_type: "payment_voucher", p_title: title, p_data: data, p_signers: signerList });
    btn.disabled = false;
    if (error) { note(msg, `Tidak berjaya disimpan: ${error.message}`, "error"); return; }
    $("#new-dialog").close();
    await load();
    openDoc(id, true);
  });

  // ---------- open a voucher: links + print view ----------
  async function openDoc(id, fresh = false) {
    openId = id;
    const d = docs.find((x) => x.id === id);
    $("#dd-body").innerHTML = '<div class="center" style="padding:30px"><div class="spinner"></div></div>';
    note($("#dd-msg"), fresh ? "Baucar disimpan. Hantar pautan di bawah kepada setiap orang untuk ditandatangani." : "", "success");
    renderLinks(d);
    $("#dd-cancel-doc").hidden = !isEditor || !d || d.status === "cancelled";
    if (!$("#doc-dialog").open) $("#doc-dialog").showModal();
    const { data, error } = await sb.rpc("admin_doc_view", { p_id: id });
    if (error || !data) { $("#dd-body").innerHTML = `<div class="notice notice--error">Tidak dapat memuatkan: ${esc(error?.message || "tiada data")}</div>`; return; }
    $("#dd-body").innerHTML = D.render(data, "../");
  }

  function renderLinks(d) {
    if (!d) { $("#dd-links").innerHTML = ""; return; }
    const ss = signersOf(d.id);
    $("#dd-links").innerHTML = d.status === "cancelled" ? "" : `<h3 class="h3" style="font-size:1.05rem;margin-bottom:10px">Pautan tandatangan</h3>
      <div class="sign-links">${ss.map((s) => {
        const url = signUrl(s.code);
        const who = s.role === "checker" ? "Checker" : s.role === "recipient" ? "Penerima" : s.label;
        const text = `Salam ${s.name || ""}. Ini pautan untuk ${s.role === "recipient" ? "akuan terima bayaran" : "semakan & kelulusan"} baucar ${d.doc_no} (RM ${D.money(d.total_cents)}) daripada Kelab Vespa Malaysia. Sila semak dan tandatangan di sini:\n${url}\n\nTerima kasih.`;
        const wa = `https://wa.me/${waNumber(s.phone)}?text=${encodeURIComponent(text)}`;
        return `<div class="sign-link">
          <div><strong>${esc(who)}</strong>: ${esc(s.name || "")} ${s.signed_at ? `<span class="pill pill--active">Sudah tandatangan</span>` : `<span class="pill pill--pending">Belum</span>`}</div>
          ${s.signed_at ? "" : `<div class="sign-link__row"><input readonly value="${esc(url)}" aria-label="Pautan ${esc(who)}">
            <button class="btn btn--small btn--line" type="button" data-copy="${esc(url)}">Salin</button>
            <a class="btn btn--small" target="_blank" rel="noopener" href="${esc(wa)}">WhatsApp</a></div>`}
        </div>`;
      }).join("")}</div>
      <p class="muted" style="font-size:.8rem;margin:8px 0 18px">Pautan ini peribadi: sesiapa yang ada pautan boleh tandatangan bagi pihak orang tersebut. Hantar terus kepada orang berkenaan sahaja.</p>`;
  }

  $("#bv-rows").addEventListener("click", (e) => { const b = e.target.closest("[data-open]"); if (b) openDoc(b.dataset.open); });
  $("#dd-links").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-copy]");
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Disalin ✓"; }
    catch { b.previousElementSibling?.select(); b.textContent = "Tekan Ctrl+C"; }
    setTimeout(() => { b.textContent = "Salin"; }, 2000);
  });
  $("#dd-close").addEventListener("click", () => $("#doc-dialog").close());
  $("#dd-print").addEventListener("click", () => { document.body.classList.add("printing-doc"); window.print(); });
  window.addEventListener("afterprint", () => document.body.classList.remove("printing-doc"));
  $("#dd-cancel-doc").addEventListener("click", async () => {
    const d = docs.find((x) => x.id === openId);
    if (!d) return;
    const reason = prompt(`Batalkan baucar ${d.doc_no}? Pautan tandatangan tidak lagi boleh digunakan.\n\nSebab pembatalan:`);
    if (reason === null) return;
    const { error } = await sb.rpc("admin_doc_cancel", { p_id: d.id, p_reason: reason });
    if (error) { note($("#dd-msg"), `Tidak berjaya: ${error.message}`, "error"); return; }
    await load();
    openDoc(d.id);
  });
  $("#bv-search").addEventListener("input", render);
  $("#bv-status").addEventListener("change", render);
  // Refresh signatures when the AJK comes back to the tab (e.g. after sending WhatsApp links).
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !$("#bv-main").hidden && !$("#new-dialog").open) load().then(() => { if ($("#doc-dialog").open && openId) openDoc(openId); }); });

  init();
})();
