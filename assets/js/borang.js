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
  const party = (d) => d.data?.payee_name || d.data?.bill_to_name || d.data?.received_from || d.data?.organiser_name || "";
  const SIGNED_TYPES = new Set(["payment_voucher", "agreement"]);
  const ROLE = { checker: "Checker", recipient: "Penerima", organiser: "Penganjur", club: "VCM" };
  const viewUrl = (code) => new URL(`../borang/lihat.html?code=${code}`, location.href).href;

  function render() {
    const q = $("#bv-search").value.trim().toLowerCase();
    const st = $("#bv-status").value;
    const ty = $("#bv-type").value;
    const list = docs.filter((d) => (st === "all" || d.status === st) && (ty === "all" || d.doc_type === ty)
      && (!q || [d.doc_no, d.title, party(d), d.data?.program, d.data?.purpose, d.data?.subject].join(" ").toLowerCase().includes(q)));
    $("#bv-rows").innerHTML = list.length ? list.map((d) => {
      const ss = signersOf(d.id);
      const signed = ss.filter((s) => s.signed_at).length;
      const [label, cls] = D.statusOf(d);
      const progress = SIGNED_TYPES.has(d.doc_type)
        ? `${ss.map((s) => `<span title="${esc(s.label)}">${s.signed_at ? "✅" : "⏳"} ${esc(ROLE[s.role] || s.label)}</span>`).join("<br>")}<br><span class="muted">${signed}/${ss.length}</span>`
        : d.doc_type === "invoice"
          ? (d.status === "completed" ? `Dibayar ${esc(D.fmtDate(d.data?.paid_on))}${d.data?.receipt_no ? `<br><span class="muted">${esc(d.data.receipt_no)}</span>` : ""}` : d.data?.due_on ? `Akhir: ${esc(D.fmtDate(d.data.due_on))}` : "—")
          : `${esc(D.METHOD[d.data?.method] || "")}${d.data?.invoice_no ? `<br><span class="muted">${esc(d.data.invoice_no)}</span>` : ""}`;
      return `<tr>
        <td style="white-space:nowrap"><strong>${esc(d.doc_no)}</strong></td>
        <td>${esc(D.TYPE[d.doc_type] || d.doc_type)}</td>
        <td style="white-space:nowrap">${esc(D.fmtDate(d.created_at))}</td>
        <td>${esc(party(d))}</td>
        <td>${esc([d.data?.program || d.data?.event_name, d.data?.purpose || d.data?.subject].filter(Boolean).join(" · "))}</td>
        <td class="num" style="text-align:right">${d.doc_type === "agreement" ? `Fi RM${D.money(d.data?.fee_cents)}/transaksi` : `RM ${D.money(d.total_cents)}`}</td>
        <td>${progress}</td>
        <td><span class="pill ${cls}">${label}</span></td>
        <td><button class="btn btn--line btn--small" type="button" data-open="${d.id}">Buka</button></td>
      </tr>`;
    }).join("") : `<tr><td colspan="9" class="muted">${docs.length ? "Tiada padanan." : "Belum ada dokumen. Klik “+ Baucar bayaran”, “+ Invois” atau “+ Resit”."}</td></tr>`;
    const live = (t) => docs.filter((d) => d.doc_type === t && d.status !== "cancelled");
    const sum = (arr) => D.money(arr.reduce((t, d) => t + d.total_cents, 0));
    const unpaid = live("invoice").filter((d) => d.status === "pending");
    $("#bv-total").textContent = docs.length
      ? `Wang keluar (baucar): RM ${sum(live("payment_voucher"))} · Wang masuk (resit): RM ${sum(live("receipt"))} · Invois belum bayar: ${unpaid.length} (RM ${sum(unpaid)}) · Baucar menunggu tandatangan: ${live("payment_voucher").filter((d) => d.status === "pending").length}`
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

  // ---------- invoice & receipt lines: description, qty, unit price ----------
  function lineRow() {
    const div = document.createElement("div");
    div.className = "form-row ln-item";
    div.style.gridTemplateColumns = "1fr 80px 130px auto";
    div.innerHTML = `<div class="field"><label>Butiran</label><input class="ln-desc" maxlength="300"></div>
      <div class="field"><label>Kuantiti</label><input class="ln-qty" type="number" min="1" step="1" value="1" inputmode="numeric"></div>
      <div class="field"><label>Harga seunit (RM)</label><input class="ln-unit" type="number" min="0" step="0.01" inputmode="decimal"></div>
      <div class="field"><label>&nbsp;</label><button type="button" class="link-btn ln-del" aria-label="Buang baris">Buang</button></div>`;
    return div;
  }
  function readLines(box) {
    return [...box.querySelectorAll(".ln-item")].map((r) => ({
      description: $(".ln-desc", r).value.trim(), qty: Math.round(Number($(".ln-qty", r).value)), unit_cents: cents($(".ln-unit", r).value || 0),
    })).filter((it) => it.description || it.unit_cents);
  }
  function sumLines(box) {
    const total = readLines(box).reduce((t, it) => t + (it.qty > 0 && it.unit_cents >= 0 ? it.qty * it.unit_cents : 0), 0);
    const el = document.querySelector(`[data-sum-for="${box.id}"]`);
    if (el) el.textContent = `Jumlah: RM ${D.money(total)}`;
    return total;
  }
  function checkLines(items, msg) {
    if (!items.length) { note(msg, "Tambah sekurang-kurangnya satu butiran.", "error"); return false; }
    if (items.some((it) => !it.description || !(it.qty >= 1) || !(it.unit_cents >= 0))) { note(msg, "Setiap baris perlu ada butiran, kuantiti 1 atau lebih, dan harga (0 untuk percuma).", "error"); return false; }
    if (!items.some((it) => it.unit_cents > 0)) { note(msg, "Jumlah mesti lebih daripada RM0.", "error"); return false; }
    return true;
  }
  document.querySelectorAll(".ln-list").forEach((box) => {
    box.addEventListener("input", () => sumLines(box));
    box.addEventListener("click", (e) => {
      if (!e.target.closest(".ln-del")) return;
      if (box.querySelectorAll(".ln-item").length > 1) e.target.closest(".ln-item").remove();
      sumLines(box);
    });
  });
  document.querySelectorAll("[data-add-line]").forEach((b) => b.addEventListener("click", () => $(`#${b.dataset.addLine}`).append(lineRow())));
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => $(`#${b.dataset.close}`).close()));
  function resetLines(id) { const box = $(`#${id}`); box.innerHTML = ""; box.append(lineRow()); sumLines(box); }

  async function createDoc(type, title, data, btn, msg, dialog) {
    btn.disabled = true;
    const { data: id, error } = await sb.rpc("admin_doc_create", { p_type: type, p_title: title, p_data: data, p_signers: [] });
    btn.disabled = false;
    if (error) { note(msg, `Tidak berjaya disimpan: ${error.message}`, "error"); return; }
    dialog.close();
    await load();
    openDoc(id, true);
  }

  $("#bv-new-inv").addEventListener("click", () => {
    $("#inv-form").reset(); resetLines("iv-items"); note($("#iv-msg"), "");
    const due = new Date(Date.now() + 14 * 864e5).toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
    $("#iv-due").value = due;
    $("#inv-dialog").showModal();
  });
  $("#inv-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = $("#iv-msg");
    const name = $("#iv-name").value.trim();
    if (!name) { note(msg, "Isi nama syarikat atau individu.", "error"); $("#iv-name").focus(); return; }
    const items = readLines($("#iv-items"));
    if (!checkLines(items, msg)) return;
    const data = {
      bill_to_name: name, attn: orNull($("#iv-attn").value), address: orNull($("#iv-address").value),
      phone: orNull($("#iv-phone").value), email: orNull($("#iv-email").value),
      subject: orNull($("#iv-subject").value), program: orNull($("#iv-program").value),
      due_on: orNull($("#iv-due").value), reference: orNull($("#iv-ref").value), notes: orNull($("#iv-notes").value), items,
    };
    createDoc("invoice", (data.subject || `Invois kepada ${name}`).slice(0, 200), data, $("#iv-save"), msg, $("#inv-dialog"));
  });

  $("#bv-new-res").addEventListener("click", () => {
    $("#res-form").reset(); resetLines("rs-items"); note($("#rs-msg"), "");
    $("#rs-paid").value = todayMYT();
    $("#res-dialog").showModal();
  });
  $("#res-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = $("#rs-msg");
    const name = $("#rs-name").value.trim();
    if (!name) { note(msg, "Isi nama pembayar.", "error"); $("#rs-name").focus(); return; }
    const items = readLines($("#rs-items"));
    if (!checkLines(items, msg)) return;
    const data = {
      received_from: name, member_no: orNull($("#rs-member").value), phone: orNull($("#rs-phone").value),
      subject: orNull($("#rs-subject").value), items, method: $("#rs-method").value,
      paid_on: orNull($("#rs-paid").value), payment_ref: orNull($("#rs-ref").value), notes: orNull($("#rs-notes").value),
    };
    createDoc("receipt", (data.subject || `Resit ${name}`).slice(0, 200), data, $("#rs-save"), msg, $("#res-dialog"));
  });

  // ---------- mark an invoice as paid ----------
  $("#dd-paid").addEventListener("click", () => {
    const d = docs.find((x) => x.id === openId);
    if (!d) return;
    $("#paid-form").reset(); note($("#pd-msg"), "");
    $("#pd-sub").textContent = `${d.doc_no} · ${d.data?.bill_to_name || ""} · RM ${D.money(d.total_cents)}`;
    $("#pd-date").value = todayMYT();
    $("#pd-receipt").checked = true;
    $("#paid-dialog").showModal();
  });
  $("#paid-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("#pd-save");
    btn.disabled = true;
    const { data: rid, error } = await sb.rpc("admin_invoice_paid", {
      p_id: openId, p_paid_on: $("#pd-date").value || todayMYT(), p_method: $("#pd-method").value,
      p_ref: $("#pd-ref").value.trim(), p_make_receipt: $("#pd-receipt").checked,
    });
    btn.disabled = false;
    if (error) { note($("#pd-msg"), `Tidak berjaya: ${error.message}`, "error"); return; }
    $("#paid-dialog").close();
    await load();
    if (rid) { openDoc(rid, true); note($("#dd-msg"), "Invois ditanda dibayar dan resit telah dijana. Hantar pautan resit di atas kepada pelanggan.", "success"); }
    else openDoc(openId);
  });

  // ---------- platform agreement (SQL 022) ----------
  $("#bv-new-agr").addEventListener("click", () => {
    $("#agr-form").reset(); note($("#ag-msg"), "");
    $("#ag-fee").value = "1.00"; $("#ag-days").value = "7";
    $("#ag-club").innerHTML = CHECKERS.slice(0, 2).map((c, i) => `<option value="${i}">${esc(c.title)}: ${esc(c.name)}</option>`).join("");
    $("#agr-dialog").showModal();
  });
  $("#agr-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("#ag-msg");
    const org = $("#ag-org").value.trim(), rep = $("#ag-rep").value.trim(), ev = $("#ag-event").value.trim();
    if (!org || !rep || !ev) { note(msg, "Isi nama penganjur, nama wakil dan nama acara.", "error"); return; }
    const fee = cents($("#ag-fee").value || 0);
    const days = Math.round(Number($("#ag-days").value));
    if (!(fee >= 0) || fee > 99999) { note(msg, "Fi platform tidak sah.", "error"); return; }
    if (!(days >= 1 && days <= 60)) { note(msg, "Tempoh pembayaran mesti 1 hingga 60 hari.", "error"); return; }
    const club = CHECKERS[Number($("#ag-club").value)];
    const data = {
      organiser_name: org, organiser_reg: orNull($("#ag-reg").value), organiser_address: orNull($("#ag-address").value),
      contact_phone: orNull($("#ag-phone").value), contact_email: orNull($("#ag-email").value),
      event_name: ev, event_venue: orNull($("#ag-venue").value), event_date: orNull($("#ag-date").value), products: orNull($("#ag-products").value),
      sales_start: orNull($("#ag-start").value), sales_end: orNull($("#ag-end").value), fee_cents: fee, payout_days: days,
      payout_bank: orNull($("#ag-bank").value), payout_account: orNull($("#ag-account").value), payout_name: orNull($("#ag-accname").value),
      special_terms: orNull($("#ag-special").value),
    };
    const signerList = [
      { role: "organiser", label: `Bagi pihak Penganjur (${org})`, name: rep, title: orNull($("#ag-rep-title").value), phone: data.contact_phone },
      { role: "club", label: "Bagi pihak Kelab Vespa Malaysia", name: club.name, title: club.title, phone: orNull($("#ag-club-phone").value) },
    ];
    const btn = $("#ag-save"); btn.disabled = true;
    const { data: id, error } = await sb.rpc("admin_doc_create", { p_type: "agreement", p_title: `Perjanjian platform: ${ev}`.slice(0, 200), p_data: data, p_signers: signerList });
    btn.disabled = false;
    if (error) { note(msg, `Tidak berjaya disimpan: ${error.message}`, "error"); return; }
    $("#agr-dialog").close();
    await load();
    openDoc(id, true);
  });

  // ---------- open a document: links + print view ----------
  async function openDoc(id, fresh = false) {
    openId = id;
    const d = docs.find((x) => x.id === id);
    $("#dd-body").innerHTML = '<div class="center" style="padding:30px"><div class="spinner"></div></div>';
    const freshMsg = d?.doc_type === "agreement" ? "Perjanjian disimpan. Hantar pautan di bawah kepada wakil penganjur dan penandatangan VCM." : d?.doc_type === "payment_voucher" ? "Baucar disimpan. Hantar pautan di bawah kepada setiap orang untuk ditandatangani."
      : d?.doc_type === "invoice" ? "Invois disimpan. Hantar pautan di atas kepada pelanggan, atau cetak / simpan PDF." : "Resit disimpan. Hantar pautan di atas kepada pembayar.";
    note($("#dd-msg"), fresh ? freshMsg : "", "success");
    renderLinks(d);
    $("#dd-cancel-doc").hidden = !isEditor || !d || d.status === "cancelled";
    $("#dd-paid").hidden = !isEditor || !d || d.doc_type !== "invoice" || d.status !== "pending";
    if (!$("#doc-dialog").open) $("#doc-dialog").showModal();
    const { data, error } = await sb.rpc("admin_doc_view", { p_id: id });
    if (error || !data) { $("#dd-body").innerHTML = `<div class="notice notice--error">Tidak dapat memuatkan: ${esc(error?.message || "tiada data")}</div>`; return; }
    $("#dd-body").innerHTML = D.render(data, "../");
  }

  function renderLinks(d) {
    if (!d) { $("#dd-links").innerHTML = ""; return; }
    if (!SIGNED_TYPES.has(d.doc_type)) {
      if (d.status === "cancelled" || !d.view_code) { $("#dd-links").innerHTML = ""; return; }
      const url = viewUrl(d.view_code);
      const who = party(d);
      const isInv = d.doc_type === "invoice";
      const text = isInv
        ? `Salam ${d.data?.attn || who}. Berikut invois ${d.doc_no} daripada Kelab Vespa Malaysia berjumlah RM ${D.money(d.total_cents)}${d.data?.due_on ? `, tarikh akhir bayaran ${D.fmtDate(d.data.due_on)}` : ""}. Invois boleh dilihat dan dimuat turun di sini:\n${url}\n\nTerima kasih.`
        : `Salam ${who}. Terima kasih atas bayaran RM ${D.money(d.total_cents)}. Resit ${d.doc_no} daripada Kelab Vespa Malaysia boleh dilihat dan dimuat turun di sini:\n${url}\n\nTerima kasih.`;
      const wa = `https://wa.me/${waNumber(d.data?.phone)}?text=${encodeURIComponent(text)}`;
      const mail = d.data?.email ? `mailto:${encodeURIComponent(d.data.email)}?subject=${encodeURIComponent(`${isInv ? "Invois" : "Resit"} ${d.doc_no} - Kelab Vespa Malaysia`)}&body=${encodeURIComponent(text)}` : "";
      $("#dd-links").innerHTML = `<h3 class="h3" style="font-size:1.05rem;margin-bottom:10px">Pautan ${isInv ? "invois" : "resit"} untuk ${esc(who)}</h3>
        <div class="sign-link"><div class="sign-link__row"><input readonly value="${esc(url)}" aria-label="Pautan dokumen">
          <button class="btn btn--small btn--line" type="button" data-copy="${esc(url)}">Salin</button>
          <a class="btn btn--small" target="_blank" rel="noopener" href="${esc(wa)}">WhatsApp</a>
          ${mail ? `<a class="btn btn--small btn--line" href="${esc(mail)}">Emel</a>` : ""}</div></div>
        <p class="muted" style="font-size:.8rem;margin:8px 0 18px">Pelanggan boleh lihat dan simpan PDF dari pautan ini. Pautan tidak boleh mengubah apa-apa.</p>`;
      return;
    }
    const ss = signersOf(d.id);
    $("#dd-links").innerHTML = d.status === "cancelled" ? "" : `<h3 class="h3" style="font-size:1.05rem;margin-bottom:10px">Pautan tandatangan</h3>
      <div class="sign-links">${ss.map((s) => {
        const url = signUrl(s.code);
        const who = ROLE[s.role] || s.label;
        const text = d.doc_type === "agreement"
          ? `Salam ${s.name || ""}. Ini pautan Perjanjian Penggunaan Platform ${d.doc_no} antara ${d.data?.organiser_name || "penganjur"} dan Kelab Vespa Malaysia untuk ${d.data?.event_name || "acara anda"}. Sila baca dan tandatangan di sini:\n${url}\n\nTerima kasih.`
          : `Salam ${s.name || ""}. Ini pautan untuk ${s.role === "recipient" ? "akuan terima bayaran" : "semakan & kelulusan"} baucar ${d.doc_no} (RM ${D.money(d.total_cents)}) daripada Kelab Vespa Malaysia. Sila semak dan tandatangan di sini:\n${url}\n\nTerima kasih.`;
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
    const reason = prompt(`Batalkan ${D.TYPE[d.doc_type] || "dokumen"} ${d.doc_no}? ${d.doc_type === "payment_voucher" ? "Pautan tandatangan tidak lagi boleh digunakan." : "Pautan akan menunjukkan dokumen ini dibatalkan."}\n\nSebab pembatalan:`);
    if (reason === null) return;
    const { error } = await sb.rpc("admin_doc_cancel", { p_id: d.id, p_reason: reason });
    if (error) { note($("#dd-msg"), `Tidak berjaya: ${error.message}`, "error"); return; }
    await load();
    openDoc(d.id);
  });
  $("#bv-search").addEventListener("input", render);
  $("#bv-status").addEventListener("change", render);
  $("#bv-type").addEventListener("change", render);
  // Refresh signatures when the AJK comes back to the tab (e.g. after sending WhatsApp links).
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !$("#bv-main").hidden && !$("#new-dialog").open && !$("#inv-dialog").open && !$("#res-dialog").open && !$("#agr-dialog").open && !$("#paid-dialog").open) load().then(() => { if ($("#doc-dialog").open && openId) openDoc(openId); }); });

  init();
})();
