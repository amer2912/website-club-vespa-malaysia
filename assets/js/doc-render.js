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

  const METHOD = { transfer: "Pindahan bank", cash: "Tunai", cheque: "Cek", fpx: "FPX (dalam talian)" };
  const STATUS = {
    pending: ["Menunggu tandatangan", "pill--pending"],
    completed: ["Lengkap", "pill--active"],
    cancelled: ["Dibatalkan", "pill--expired"],
  };
  const TYPE = { payment_voucher: "Baucar bayaran", invoice: "Invois", receipt: "Resit", agreement: "Perjanjian" };
  const todayMYT = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
  // [label, pill class] for a document, by type
  function statusOf(doc) {
    if (doc.status === "cancelled") return STATUS.cancelled;
    if (doc.doc_type === "invoice") {
      if (doc.status === "completed") return ["Dibayar", "pill--active"];
      return doc.data?.due_on && doc.data.due_on < todayMYT() ? ["Lewat bayar", "pill--expired"] : ["Belum bayar", "pill--pending"];
    }
    if (doc.doc_type === "receipt") return ["Diterima", "pill--active"];
    if (doc.doc_type === "agreement") return doc.status === "completed" ? ["Berkuat kuasa", "pill--active"] : ["Menunggu tandatangan", "pill--pending"];
    return STATUS[doc.status] || STATUS.pending;
  }
  const CLUB_BANK = { bank: "Malayan Banking Berhad (Maybank)", name: "Kelab Vespa Malaysia", account: "514495739571" };
  const CLUB_EMAIL = "vespaclubmalaysia1946@gmail.com";

  const letterhead = (base) => `<header class="doc-lh">
        <img src="${base}assets/img/logo.png" alt="" width="64" height="64">
        <div><strong>KELAB VESPA MALAYSIA (VESPA CLUB MALAYSIA)</strong>
        <span>No 40-3, Jalan 8/23E, Danau Kota, 53300 Kuala Lumpur · (PPM-010-14-02082019)</span>
        <span>${CLUB_EMAIL} · vespaclubmalaysia.com</span></div>
      </header>`;

  // Invoice and receipt lines: Bil. / Butiran / Kuantiti / Harga seunit / Jumlah
  function lines(items, total, totalLabel) {
    return `<table class="doc-items">
      <thead><tr><th style="width:7%">Bil.</th><th>Butiran</th><th style="width:11%;text-align:center">Kuantiti</th><th style="width:17%;text-align:right">Harga seunit (RM)</th><th style="width:17%;text-align:right">Jumlah (RM)</th></tr></thead>
      <tbody>${items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.description)}</td><td style="text-align:center">${esc(it.qty)}</td><td class="num">${Number(it.unit_cents) ? money(it.unit_cents) : "Percuma"}</td><td class="num">${money(it.amount_cents)}</td></tr>`).join("")}</tbody>
    </table>
    <table class="doc-totals">
      <tr><td>Jumlah kecil</td><td class="num">${money(total)}</td></tr>
      <tr><td>SST</td><td class="num">Tiada</td></tr>
      <tr class="doc-totals__grand"><td>${totalLabel}</td><td class="num">RM ${money(total)}</td></tr>
    </table>
    <p class="doc-words">Ringgit Malaysia: ${esc(rmWords(total))}</p>`;
  }

  function headBlock(doc, title, sub, metaRows) {
    const [statusText, statusCls] = statusOf(doc);
    return `<div class="doc-head">
        <div><h2>${title}</h2><span class="muted">${sub}</span></div>
        <table class="doc-meta">
          ${metaRows.filter((r) => r[1]).map(([k, v, strong]) => `<tr><th>${k}</th><td>${strong ? `<strong>${esc(v)}</strong>` : esc(v)}</td></tr>`).join("")}
          <tr><th>Status</th><td><span class="pill ${statusCls}">${statusText}</span></td></tr>
        </table>
      </div>
      ${doc.status === "cancelled" ? `<div class="notice notice--error" style="margin-bottom:14px">Dokumen ini telah DIBATALKAN${doc.cancel_reason ? `: ${esc(doc.cancel_reason)}` : ""}.</div>` : ""}`;
  }

  function invoice(doc, base) {
    const d = doc.data || {};
    const paid = doc.status === "completed";
    const party = [d.attn ? `U.P.: ${esc(d.attn)}` : "", d.address ? esc(d.address).replace(/\n/g, "<br>") : "", [d.phone, d.email].filter(Boolean).map(esc).join(" · ")].filter(Boolean).join("<br>");
    return `<article class="doc ${doc.status === "cancelled" ? "doc--cancelled" : ""}">
      ${letterhead(base)}
      ${headBlock(doc, "INVOIS", "INVOICE", [["No. Invois", doc.doc_no, true], ["Tarikh", fmtDate(doc.created_at)], ["Tarikh akhir bayaran", d.due_on ? fmtDate(d.due_on) : ""], ["Rujukan", d.reference]])}
      <div class="doc-party"><div class="doc-party__h">DIBILKAN KEPADA / BILL TO</div><strong>${esc(d.bill_to_name)}</strong>${party ? `<br>${party}` : ""}</div>
      ${d.subject || d.program ? `<p class="doc-subject"><strong>Perkara:</strong> ${esc([d.subject, d.program].filter(Boolean).join(" · "))}</p>` : ""}
      ${lines(d.items || [], doc.total_cents, paid ? "JUMLAH (DIBAYAR)" : "JUMLAH PERLU DIBAYAR")}
      ${paid ? `<div class="doc-box doc-box--paid"><b>TELAH DIBAYAR</b>
          ${d.paid_on ? `Tarikh bayaran: ${esc(fmtDate(d.paid_on))}<br>` : ""}${d.paid_method ? `Kaedah: ${esc(METHOD[d.paid_method] || d.paid_method)}<br>` : ""}${d.paid_ref ? `Rujukan: ${esc(d.paid_ref)}<br>` : ""}${d.receipt_no ? `No. resit: ${esc(d.receipt_no)}` : ""}</div>`
        : `<div class="doc-box"><b>Maklumat pembayaran</b>
          Nama akaun: <strong>${CLUB_BANK.name}</strong><br>Bank: <strong>${CLUB_BANK.bank}</strong><br>No. akaun: <strong>${CLUB_BANK.account}</strong><br>
          Sila nyatakan <strong>${esc(doc.doc_no)}</strong> sebagai rujukan pembayaran dan emelkan bukti pembayaran kepada ${CLUB_EMAIL}.</div>`}
      ${d.notes ? `<p class="doc-note">${esc(d.notes)}</p>` : ""}
      <p class="doc-foot">Kelab Vespa Malaysia ialah pertubuhan berdaftar dan tidak berdaftar di bawah Cukai Jualan dan Perkhidmatan (SST). Invois ini dijana oleh komputer dan tidak memerlukan tandatangan.</p>
    </article>`;
  }

  function receipt(doc, base) {
    const d = doc.data || {};
    return `<article class="doc ${doc.status === "cancelled" ? "doc--cancelled" : ""}">
      ${letterhead(base)}
      ${headBlock(doc, "RESIT", "OFFICIAL RECEIPT", [["No. Resit", doc.doc_no, true], ["Tarikh", fmtDate(d.paid_on || doc.created_at)], ["No. Ahli", d.member_no], ["Invois", d.invoice_no]])}
      <div class="doc-party"><div class="doc-party__h">DITERIMA DARIPADA / RECEIVED FROM</div><strong>${esc(d.received_from)}</strong>${d.attn ? `<br>U.P.: ${esc(d.attn)}` : ""}${d.member_no ? `<br>No. Ahli: ${esc(d.member_no)}` : ""}</div>
      ${d.subject ? `<p class="doc-subject"><strong>Perkara:</strong> ${esc(d.subject)}</p>` : ""}
      ${lines(d.items || [], doc.total_cents, "JUMLAH DITERIMA")}
      <div class="doc-box doc-box--paid"><b>Status bayaran: TELAH DIBAYAR SEPENUHNYA</b>
        Kaedah bayaran: <strong>${esc(METHOD[d.method] || d.method || "—")}</strong>${d.method === "transfer" ? ` ke akaun Maybank ${CLUB_BANK.account} (${CLUB_BANK.name})` : ""}<br>
        ${d.paid_on ? `Tarikh bayaran: ${esc(fmtDate(d.paid_on))}<br>` : ""}${d.payment_ref ? `Rujukan: ${esc(d.payment_ref)}` : ""}</div>
      ${d.notes ? `<p class="doc-note">${esc(d.notes)}</p>` : ""}
      <p class="doc-foot">Terima kasih atas sokongan anda kepada Kelab Vespa Malaysia. Resit ini dijana oleh komputer dan tidak memerlukan tandatangan.<br><em>Dari Komuniti, Untuk Komuniti, Demi Legasi</em></p>
    </article>`;
  }

  // Platform agreement for outside organisers (SQL 022)
  function agreement(doc, base) {
    const d = doc.data || {};
    const fee = `RM${money(d.fee_cents ?? 100)}`;
    const days = Number(d.payout_days ?? 7);
    const org = esc(d.organiser_name);
    const v = (x, dash = "—") => (x ? esc(x) : dash);
    const sales = d.sales_start || d.sales_end ? `${d.sales_start ? fmtDate(d.sales_start) : "tarikh halaman dibuka"} hingga ${d.sales_end ? fmtDate(d.sales_end) : "tarikh ditutup oleh VCM"}` : "seperti yang dipersetujui bersama";
    const [statusText, statusCls] = statusOf(doc);
    return `<article class="doc doc--agreement ${doc.status === "cancelled" ? "doc--cancelled" : ""}">
      ${letterhead(base)}
      <div class="doc-head">
        <div><h2>PERJANJIAN PENGGUNAAN PLATFORM</h2><span class="muted">Jualan tiket dan barangan acara melalui laman web Kelab Vespa Malaysia</span></div>
        <table class="doc-meta">
          <tr><th>No. Perjanjian</th><td><strong>${esc(doc.doc_no)}</strong></td></tr>
          <tr><th>Tarikh</th><td>${esc(fmtDate(doc.created_at))}</td></tr>
          <tr><th>Status</th><td><span class="pill ${statusCls}">${statusText}</span></td></tr>
        </table>
      </div>
      ${doc.status === "cancelled" ? `<div class="notice notice--error" style="margin-bottom:14px">Perjanjian ini telah DIBATALKAN${doc.cancel_reason ? `: ${esc(doc.cancel_reason)}` : ""}.</div>` : ""}
      <p><strong>PERJANJIAN INI</strong> dibuat pada tarikh di atas <strong>ANTARA</strong>:</p>
      <p><strong>KELAB VESPA MALAYSIA (VESPA CLUB MALAYSIA)</strong> (No. Pendaftaran PPM-010-14-02082019), pertubuhan berdaftar di bawah Akta Pertubuhan 1966, beralamat di No 40-3, Jalan 8/23E, Danau Kota, 53300 Kuala Lumpur (<strong>"VCM"</strong>);</p>
      <p><strong>DAN</strong></p>
      <p><strong>${org}</strong>${d.organiser_reg ? ` (No. Pendaftaran ${esc(d.organiser_reg)})` : ""}${d.organiser_address ? `, beralamat di ${esc(d.organiser_address)}` : ""} (<strong>"Penganjur"</strong>).</p>

      <h3 class="doc-h">Butiran acara dan jualan</h3>
      <table class="doc-kv">
        <tr><th>Nama acara</th><td>${v(d.event_name)}</td></tr>
        <tr><th>Tarikh &amp; tempat acara</th><td>${v([d.event_date ? fmtDate(d.event_date) : "", d.event_venue].filter(Boolean).join(" · "))}</td></tr>
        <tr><th>Barangan / tiket dijual</th><td>${v(d.products)}</td></tr>
        <tr><th>Tempoh jualan</th><td>${esc(sales)}</td></tr>
        <tr><th>Fi platform</th><td><strong>${fee} bagi setiap transaksi berjaya</strong>, ditanggung oleh Penganjur</td></tr>
        <tr><th>Tempoh pembayaran kepada Penganjur</th><td>${days} hari bekerja selepas tarikh acara</td></tr>
        <tr><th>Akaun bank Penganjur</th><td>${v([d.payout_bank, d.payout_account, d.payout_name ? `(${d.payout_name})` : ""].filter(Boolean).join(" · "))}</td></tr>
        <tr><th>Wakil Penganjur</th><td>${v([d.contact_phone, d.contact_email].filter(Boolean).join(" · "))}</td></tr>
      </table>

      <h3 class="doc-h">Terma dan syarat</h3>
      <ol class="doc-terms">
        <li><strong>Perkhidmatan.</strong> VCM membenarkan Penganjur menggunakan laman web vespaclubmalaysia.com untuk menjual tiket dan/atau barangan acara di atas, termasuk halaman acara, pembayaran dalam talian (FPX) melalui gerbang pembayaran VCM, tiket berkod QR untuk pembeli, sistem kaunter untuk daftar masuk dan penyerahan barangan, serta senarai pembeli dalam format CSV.</li>
        <li><strong>Kutipan wang.</strong> Semua bayaran pembeli dikutip ke dalam akaun VCM. VCM memegang wang tersebut bagi pihak Penganjur sehingga pembayaran dibuat mengikut Fasal 3.</li>
        <li><strong>Pembayaran kepada Penganjur.</strong> Dalam tempoh ${days} hari bekerja selepas tarikh acara, VCM akan membayar kepada akaun bank Penganjur di atas jumlah jualan bersih, iaitu jumlah kutipan <em>tolak</em> (a) fi platform ${fee} bagi setiap transaksi berjaya, (b) caj gerbang pembayaran sebenar yang dikenakan oleh penyedia pembayaran, dan (c) sebarang pemulangan wang atau tuntutan balik (chargeback). VCM akan menyertakan penyata jualan bersama pembayaran.</li>
        <li><strong>Fi platform.</strong> Fi platform dikenakan bagi setiap transaksi yang berjaya dibayar, tanpa mengira bilangan barangan dalam transaksi tersebut. Fi platform tidak dikembalikan walaupun transaksi kemudiannya dibatalkan atau dipulangkan.</li>
        <li><strong>Tanggungjawab Penganjur.</strong> Penganjur bertanggungjawab sepenuhnya ke atas acara dan barangan yang dijual, termasuk permit dan kelulusan pihak berkuasa, keselamatan peserta, insurans, harga, stok dan kualiti barangan, penyerahan atau penghantaran barangan, layanan pertanyaan pembeli, dan pematuhan undang-undang yang berkaitan.</li>
        <li><strong>Pemulangan wang.</strong> Polisi pemulangan wang ditentukan oleh Penganjur dan dipaparkan di halaman acara. Jika acara dibatalkan atau ditangguhkan, Penganjur hendaklah memaklumkan VCM secara bertulis dengan segera, dan VCM akan memproses pemulangan wang daripada kutipan yang masih dipegang. Jika kutipan telah dibayar kepada Penganjur, Penganjur bertanggungjawab memulangkan wang kepada pembeli.</li>
        <li><strong>Data peribadi.</strong> Data pembeli hanya digunakan untuk urusan acara ini, selaras dengan Akta Perlindungan Data Peribadi 2010. Penganjur tidak boleh menjual, berkongsi atau menggunakan data pembeli untuk tujuan lain tanpa kebenaran pembeli.</li>
        <li><strong>Nama dan logo VCM.</strong> Penggunaan platform tidak bermaksud acara ini dianjurkan atau disokong oleh VCM. Penganjur tidak boleh menggunakan nama atau logo VCM dalam promosi tanpa kebenaran bertulis VCM, kecuali untuk menyatakan bahawa jualan dibuat melalui laman web VCM.</li>
        <li><strong>Had tanggungan.</strong> VCM tidak bertanggungjawab ke atas pembatalan acara, kecederaan, kehilangan, kerosakan atau kelewatan barangan. Jumlah tanggungan VCM di bawah perjanjian ini tidak melebihi jumlah fi platform yang diterima oleh VCM bagi acara ini. VCM akan berusaha memastikan platform berfungsi, tetapi tidak menjamin ia bebas daripada gangguan teknikal.</li>
        <li><strong>Penamatan.</strong> Mana-mana pihak boleh menamatkan perjanjian ini dengan notis bertulis. VCM boleh menutup jualan dengan serta-merta jika terdapat penipuan, aduan serius atau pelanggaran perjanjian. Selepas penamatan, kutipan yang dipegang akan diselesaikan mengikut Fasal 3 dan 6.</li>
        <li><strong>Am.</strong> Perjanjian ini tertakluk kepada undang-undang Malaysia. Sebarang pindaan hendaklah dibuat secara bertulis dan dipersetujui kedua-dua pihak. Tandatangan digital melalui sistem VCM, berserta nama dan masa yang direkodkan, adalah sah sebagai tandatangan pihak-pihak.</li>
        ${d.special_terms ? `<li><strong>Syarat tambahan.</strong> ${esc(d.special_terms)}</li>` : ""}
      </ol>
      <div class="doc-endblock"><p>Dengan menandatangani perjanjian ini, setiap pihak mengesahkan telah membaca, memahami dan bersetuju dengan semua terma di atas.</p>
      <div class="doc-signs">${(doc.signers || []).map(signerBox).join("")}</div></div>
      <p class="doc-foot">Dokumen ini dijana oleh sistem Kelab Vespa Malaysia. Setiap tandatangan digital direkodkan bersama nama dan masa ia dibuat.</p>
    </article>`;
  }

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
    const [statusText, statusCls] = statusOf(doc);
    const row = (k, v) => (v ? `<tr><th>${k}</th><td>${esc(v)}</td></tr>` : "");
    return `<article class="doc ${doc.status === "cancelled" ? "doc--cancelled" : ""}">
      ${letterhead(base)}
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
    if (doc.doc_type === "invoice") return invoice(doc, base);
    if (doc.doc_type === "receipt") return receipt(doc, base);
    if (doc.doc_type === "agreement") return agreement(doc, base);
    return `<div class="notice notice--warn">Jenis dokumen belum disokong: ${esc(doc.doc_type)}</div>`;
  }

  window.VCMDoc = { render, rmWords, money, fmtDate, fmtTime, esc, STATUS, METHOD, TYPE, statusOf, todayMYT };
})();
