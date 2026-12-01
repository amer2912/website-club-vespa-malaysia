/* =========================================================
   Vespa Club Malaysia: printable documents (shared)
   Used by ahli/borang.html (AJK) and borang/tandatangan.html
   (people who sign). Turns a document from the database
   (SQL 020, doc_json) into the paper layout.
   ========================================================= */
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (cents) => (Number(cents || 0) / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (d) => {
    if (!d) return "—";
    const date = String(d).length === 10 ? new Date(`${d}T00:00:00+08:00`) : new Date(d);
    return date.toLocaleDateString("ms-MY", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });
  };
  const fmtTime = (ts) => ts ? new Date(ts).toLocaleString("ms-MY", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kuala_Lumpur" }) : "";

  // Ringgit in Malay words: 3550.50 -> "Tiga Ribu Lima Ratus Lima Puluh Ringgit dan Lima Puluh Sen Sahaja"
  const ONES = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Lapan", "Sembilan"];
  function under1000(n) {
    const out = [];
    const h = Math.floor(n / 100), rest = n % 100;
    if (h) out.push(h === 1 ? "Seratus" : `${ONES[h]} Ratus`);
    if (rest >= 20) { out.push(`${ONES[Math.floor(rest / 10)]} Puluh`); if (rest % 10) out.push(ONES[rest % 10]); }
    else if (rest >= 11) out.push(rest === 11 ? "Sebelas" : `${ONES[rest - 10]} Belas`);
    else if (rest === 10) out.push("Sepuluh");
    else if (rest) out.push(ONES[rest]);
    return out.join(" ");
  }
  function words(n) {
    if (n === 0) return "Kosong";
    const parts = [];
    const m = Math.floor(n / 1e6), t = Math.floor((n % 1e6) / 1000), r = n % 1000;
    if (m) parts.push(m === 1 ? "Sejuta" : `${under1000(m)} Juta`);
    if (t) parts.push(t === 1 ? "Seribu" : `${under1000(t)} Ribu`);
    if (r) parts.push(under1000(r));
    return parts.join(" ");
  }
  function rmWords(cents) {
    const c = Math.round(Number(cents || 0));
    const rm = Math.floor(c / 100), sen = c % 100;
    let s = rm ? `${words(rm)} Ringgit` : "";
    if (sen) s += `${s ? " dan " : ""}${words(sen)} Sen`;
    return `${s || "Kosong"} Sahaja`;
  }

  const METHOD = { transfer: "Pindahan bank", cash: "Tunai", cheque: "Cek" };
  const STATUS = {
    pending: ["Menunggu tandatangan", "pill--pending"],
    completed: ["Lengkap", "pill--active"],
    cancelled: ["Dibatalkan", "pill--expired"],
  };

  function signerBox(s) {
    const signed = !!s.signed_at;
    return `<div class="doc-sign">
      <div class="doc-sign__label">${esc(s.label)}</div>
      <div class="doc-sign__pad">${signed && s.signature ? `<img src="${esc(s.signature)}" alt="Tandatangan ${esc(s.signed_name || s.name || "")}">` : `<span class="muted">${signed ? "" : "Belum ditandatangani"}</span>`}</div>
      <div class="doc-sign__line"></div>
      <div class="doc-sign__name">${esc(s.signed_name || s.name || "Nama: ....................................")}</div>
      ${s.title ? `<div>${esc(s.title)}</div>` : ""}
      ${s.signed_ic ? `<div>No. K/P: ${esc(s.signed_ic)}</div>` : ""}
      <div class="doc-sign__time">${signed ? `Ditandatangani secara digital: ${esc(fmtTime(s.signed_at))}` : ""}</div>
    </div>`;
  }

  function voucher(doc, base) {
    const d = doc.data || {};
    const items = Array.isArray(d.items) ? d.items : [];
    const [statusText, statusCls] = STATUS[doc.status] || STATUS.pending;
    const row = (k, v) => (v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : "");
    return `<article class="doc ${doc.status === "cancelled" ? "doc--cancelled" : ""}">
      <header class="doc-lh">
        <img src="${base}assets/img/logo.png" alt="" width="64" height="64">
        <div><strong>KELAB VESPA MALAYSIA (VESPA CLUB MALAYSIA)</strong>
        <span>No 40-3, Jalan 8/23E, Danau Kota, 53300 Kuala Lumpur · (PPM-010-14-02082019)</span>
        <span>vespaclubmalaysia1946@gmail.com · vespaclubmalaysia.com</span></div>
      </header>
      <div class="doc-head">
        <div><h2>BAUCAR BAYARAN</h2><span class="muted">PAYMENT VOUCHER</span></div>
        <table class="doc-meta">
          <tr><th>No. Baucar</th><td><strong>${esc(doc.doc_no)}</strong></td></tr>
          <tr><th>Tarikh</th><td>${esc(fmtDate(doc.created_at))}</td></tr>
          <tr><th>Status</th><td><span class="pill ${statusCls}">${statusText}</span></td></tr>
        </table>
      </div>
      ${doc.status === "cancelled" ? `<div class="notice notice--error" style="margin-bottom:14px">Baucar ini telah DIBATALKAN${doc.cancel_reason ? `: ${esc(doc.cancel_reason)}` : ""}.</div>` : ""}
      <table class="doc-kv">
        ${row("Dibayar kepada", d.payee_name)}
        ${row("No. K/P / SSM", d.payee_ic)}
        ${row("No. telefon", d.payee_phone)}
        ${row("Bank / No. akaun", [d.payee_bank, d.payee_account].filter(Boolean).join(" · "))}
        ${row("Program / Acara", d.program)}
        ${row("Tujuan bayaran", d.purpose)}
      </table>
      <table class="doc-items">
        <thead><tr><th style="width:8%">Bil.</th><th>Butiran</th><th style="width:24%;text-align:right">Amaun (RM)</th></tr></thead>
        <tbody>${items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.description)}</td><td class="num">${money(it.amount_cents)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td colspan="2">JUMLAH</td><td class="num">RM ${money(doc.total_cents)}</td></tr></tfoot>
      </table>
      <p class="doc-words">Ringgit Malaysia: ${esc(rmWords(doc.total_cents))}</p>
      <table class="doc-kv">
        ${row("Kaedah bayaran", METHOD[d.method] || d.method)}
        ${row("Tarikh bayaran", d.paid_on ? fmtDate(d.paid_on) : "")}
        ${row("No. rujukan", d.payment_ref)}
        ${row("Catatan", d.notes)}
      </table>
      <div class="doc-signs">${(doc.signers || []).map(signerBox).join("")}</div>
      <p class="doc-foot">Dokumen ini dijana oleh sistem Kelab Vespa Malaysia. Setiap tandatangan digital direkodkan bersama nama dan masa ia dibuat.</p>
    </article>`;
  }

  // base: path from the page to the site root ("../" for pages one folder deep)
  function render(doc, base = "../") {
    if (doc.doc_type === "payment_voucher") return voucher(doc, base);
    return `<div class="notice notice--warn">Jenis dokumen belum disokong: ${esc(doc.doc_type)}</div>`;
  }

  window.VCMDoc = { render, rmWords, money, fmtDate, fmtTime, esc, STATUS, METHOD };
})();
