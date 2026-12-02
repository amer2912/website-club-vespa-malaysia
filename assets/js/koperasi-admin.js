/* =========================================================
   Vespa Club Malaysia: cooperative applicants (ahli/koperasi.html)
   AJK list, CSV export and the Jadual Pertama print layout.
   Access is enforced by the database (SQL 007 + 023).
   ========================================================= */
(() => {
  const cfg = window.VCM_SUPABASE || {};
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const note = (text, kind = "info") => { const el = $("#kp-msg"); el.textContent = text || ""; el.className = `notice notice--${kind}`; el.hidden = !text; };
  const view = (id) => ["kp-loading", "kp-denied", "kp-main"].forEach((v) => { $(`#${v}`).hidden = v !== id; });
  const deny = (t, x) => { $("#kp-denied-title").textContent = t; $("#kp-denied-text").textContent = x; view("kp-denied"); };
  const ic = (n) => (n && n.length === 12 ? `${n.slice(0, 6)}-${n.slice(6, 8)}-${n.slice(8)}` : n || "");
  const fmt = (ts) => new Date(ts).toLocaleString("ms-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" });
  const formUrl = new URL("../borang/koperasi.html", location.href).href;
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) { deny("Belum disambungkan", "Sistem ahli belum disambungkan."); return; }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  let list = [];
  let isEditor = false;
  try { $("#kp-coopname").value = localStorage.getItem("vcm-coop-name") || "Koperasi Vespa Jengka Berhad"; $("#kp-coopaddr").value = localStorage.getItem("vcm-coop-addr") || ""; } catch { /* private mode */ }
  ["kp-coopname", "kp-coopaddr"].forEach((id) => $(`#${id}`).addEventListener("input", () => { try { localStorage.setItem(id === "kp-coopname" ? "vcm-coop-name" : "vcm-coop-addr", $(`#${id}`).value); } catch { /* ignore */ } }));

  async function init() {
    const { data } = await sb.auth.getSession();
    if (!data.session) { deny("Sila log masuk", "Log masuk di portal ahli dengan emel AJK dahulu."); return; }
    const r = await sb.rpc("my_admin_role");
    const role = r.error ? null : r.data;
    if (!role) { deny("AJK sahaja", "Akaun anda tiada akses AJK."); return; }
    isEditor = role === "editor";
    view("kp-main");
    await load();
  }
  async function load() {
    const { data, error } = await sb.from("coop_applicants").select("*").order("created_at", { ascending: true });
    if (error) { note(/coop_applicants/.test(error.message) ? "Jadual belum dicipta. Jalankan supabase/migrations/023_coop_applicants.sql dalam Supabase SQL Editor." : `Tidak dapat memuatkan: ${error.message}`, "error"); return; }
    list = data || [];
    render();
  }
  function render() {
    const q = $("#kp-search").value.trim().toLowerCase();
    const rows = list.map((r, i) => ({ ...r, no: i + 1 })).filter((r) => !q || [r.full_name, r.nric, r.phone, r.occupation, r.member_no].join(" ").toLowerCase().includes(q));
    $("#kp-rows").innerHTML = rows.length ? rows.map((r) => `<tr>
      <td>${r.no}</td><td><strong>${esc(r.full_name)}</strong><br><span class="muted" style="font-size:.8rem">${esc(r.address)}</span></td>
      <td style="white-space:nowrap">${esc(ic(r.nric))}</td><td>${esc(r.age)}</td><td>${esc(r.occupation)}</td>
      <td style="white-space:nowrap">${esc(r.phone)}${r.email ? `<br><span class="muted" style="font-size:.8rem">${esc(r.email)}</span>` : ""}</td>
      <td>${esc(r.member_no || "")}</td><td style="white-space:nowrap">${esc(fmt(r.created_at))}</td>
      <td><img src="${esc(r.signature)}" alt="Tandatangan" style="max-height:40px;max-width:120px"></td>
      <td>${isEditor ? `<button class="link-btn" type="button" data-del="${r.id}">Padam</button>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="10" class="muted">${list.length ? "Tiada padanan." : "Belum ada pemohon. Salin pautan borang dan kongsi melalui WhatsApp."}</td></tr>`;
    $("#kp-total").textContent = `${list.length} pemohon`;
  }
  $("#kp-search").addEventListener("input", render);
  $("#kp-rows").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const r = list.find((x) => x.id === b.dataset.del);
    if (!r || !confirm(`Padam ${r.full_name} (${ic(r.nric)}) daripada senarai pemohon? Tindakan ini tidak boleh diundur.`)) return;
    const { error } = await sb.rpc("admin_coop_delete", { p_id: r.id });
    if (error) { note(`Tidak berjaya: ${error.message}`, "error"); return; }
    await load();
  });
  $("#kp-copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(formUrl); note(`Pautan disalin: ${formUrl}`, "success"); } catch { note(`Pautan borang: ${formUrl}`, "info"); }
  });
  $("#kp-export").addEventListener("click", () => {
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["Bil.", "Nama Penuh", "No. Kad Pengenalan", "Umur", "Pekerjaan", "Alamat Rumah", "No. Telefon", "Emel", "No. Ahli VCM", "Tarikh Daftar"];
    const lines = list.map((r, i) => [i + 1, r.full_name, `'${ic(r.nric)}`, r.age, r.occupation, r.address, `'${r.phone}`, r.email, r.member_no, fmt(r.created_at)].map(cell).join(","));
    const blob = new Blob(["﻿" + [head.map(cell).join(","), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `pemohon-koperasi-${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" })}.csv`; a.click();
  });

  // Jadual Pertama layout: 10 applicants per page, as in the official form.
  function printPages() {
    const name = $("#kp-coopname").value.trim();
    const addr = $("#kp-coopaddr").value.trim();
    const coop = name ? esc(name.replace(/^koperasi\s+/i, "").replace(/\s+berhad$/i, "")) : "....................................................";
    const pages = [];
    const all = list.length ? list : [];
    const n = Math.max(1, Math.ceil(all.length / 10));
    for (let p = 0; p < n; p++) {
      const slice = all.slice(p * 10, p * 10 + 10);
      const rows = Array.from({ length: 10 }, (_, k) => {
        const r = slice[k]; const no = p * 10 + k + 1;
        return r ? `<tr><td>${no}.</td><td>${esc(r.full_name)}</td><td>${esc(ic(r.nric))}</td><td>${esc(r.age)}</td><td>${esc(r.occupation)}</td><td class="addr">${esc(r.address)}</td><td class="sig"><img src="${esc(r.signature)}" alt=""></td><td>${esc(r.phone)}</td></tr>`
          : `<tr><td>${no}.</td><td></td><td></td><td></td><td></td><td></td><td class="sig"></td><td></td></tr>`;
      }).join("");
      pages.push(`<section class="j1">
        <div class="j1-head"><b>JADUAL PERTAMA</b><br><b>AKTA KOPERASI 1993</b><br><b>PERATURAN-PERATURAN KOPERASI 2010</b><br>[Subperaturan 3(1)]<br><br><b>PERMOHONAN BAGI PENDAFTARAN KOPERASI</b></div>
        <p>Di bawah seksyen 6 Akta Koperasi 1993, kami yang bertandatangan di bawah, memohon supaya koperasi kami didaftarkan sebagai koperasi dengan liabiliti terhad di bawah nama Koperasi <b>${coop}</b> Berhad dan mempunyai alamat berdaftar seperti berikut:</p>
        <p class="j1-addr">${addr ? esc(addr) : "&nbsp;"}</p>
        <p>Kami dengan ini juga, mengemukakan tiga salinan Undang-undang Kecil, yang diterima pakai di mesyuarat agung permulaan kami yang padanya koperasi ini dibentuk, yang ditandatangani dengan sewajarnya bagi pendaftaran dan satu salinan minit mesyuarat agung permulaan itu.</p>
        <div class="j1-title"><b>SENARAI PEMOHON</b></div>
        <table class="j1-table"><thead><tr><th style="width:4%">Bil.</th><th style="width:20%">Nama Penuh</th><th style="width:11%">Nombor Kad Pengenalan</th><th style="width:5%">Umur</th><th style="width:11%">Pekerjaan</th><th style="width:24%">Alamat Rumah</th><th style="width:13%">Tandatangan</th><th style="width:12%">No. Telefon</th></tr></thead><tbody>${rows}</tbody></table>
        <div class="j1-foot">Suruhanjaya/PK-Daftar/01/L2<br>Keluaran:04/Pindaan:01<span>Muka surat ${p + 1} / ${n}</span></div>
      </section>`);
    }
    $("#kp-print").innerHTML = pages.join("");
  }
  $("#kp-printbtn").addEventListener("click", () => {
    if (!list.length && !confirm("Belum ada pemohon. Cetak borang kosong?")) return;
    printPages();
    setTimeout(() => window.print(), 300);   // let the signature images load
  });
  init();
})();
