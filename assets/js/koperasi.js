/* =========================================================
   Vespa Club Malaysia: cooperative applicant form
   (borang/koperasi.html). Public link, no login. One entry
   per NRIC; rules are enforced by the database (SQL 023).
   ========================================================= */
(() => {
  // Name of the proposed cooperative, shown at the top of the form. Leave "" until it is decided.
  const COOP_NAME = "Koperasi Vespa Jengka Berhad";
  const cfg = window.VCM_SUPABASE || {};
  const $ = (s) => document.querySelector(s);
  const note = (text, kind = "info") => { const el = $("#kp-msg"); el.textContent = text || ""; el.className = `notice notice--${kind}`; el.hidden = !text; };
  if (COOP_NAME) $("#kp-coop").textContent = `Senarai pemohon bagi pendaftaran ${COOP_NAME} di bawah seksyen 6 Akta Koperasi 1993 (Jadual Pertama, Peraturan-Peraturan Koperasi 2010).`;
  if (!cfg.url || !cfg.anonKey || !window.supabase?.createClient) { note("Borang belum tersedia.", "error"); $("#kp-form").hidden = true; return; }
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: false } });
  const pad = window.VCMSigPad($("#sg-pad"));
  $("#sg-clear").addEventListener("click", () => pad.clear());

  // Show the age worked out from the NRIC as the person types (the database checks it again).
  function ageFromIC(ic) {
    const d = ic.replace(/\D/g, "");
    if (d.length !== 12) return null;
    const yy = Number(d.slice(0, 2)), mm = Number(d.slice(2, 4)), dd = Number(d.slice(4, 6));
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kuala_Lumpur" }));
    const year = yy > now.getFullYear() % 100 ? 1900 + yy : 2000 + yy;
    const dob = new Date(year, mm - 1, dd);
    if (dob.getMonth() !== mm - 1 || dob.getDate() !== dd) return NaN;
    let age = now.getFullYear() - year;
    if (now < new Date(now.getFullYear(), mm - 1, dd)) age--;
    return age;
  }
  $("#kp-ic").addEventListener("input", () => {
    const a = ageFromIC($("#kp-ic").value);
    $("#kp-age").textContent = a === null ? "" : Number.isNaN(a) ? "Tarikh lahir dalam No. K/P tidak sah." : `Umur: ${a} tahun`;
  });

  $("#kp-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const v = (id) => $(id).value.trim();
    const age = ageFromIC(v("#kp-ic"));
    if (v("#kp-name").length < 3) return note("Sila isi nama penuh.", "error");
    if (age === null || Number.isNaN(age)) return note("No. kad pengenalan mesti 12 digit yang sah.", "error");
    if (age < 18) return note("Pemohon mesti berumur 18 tahun ke atas.", "error");
    if (v("#kp-job").length < 2) return note("Sila isi pekerjaan.", "error");
    if (v("#kp-address").length < 10) return note("Sila isi alamat rumah penuh.", "error");
    if (!/^\+?[0-9][0-9 -]{7,18}$/.test(v("#kp-phone"))) return note("No. telefon tidak sah.", "error");
    if (pad.drawn() < 30) return note("Sila lukis tandatangan anda di dalam kotak.", "error");
    if (!$("#kp-agree").checked) return note("Sila tandakan kotak persetujuan.", "error");
    const sig = pad.toPNG();
    if (!sig) return note("Sila lukis tandatangan anda di dalam kotak.", "error");
    const btn = $("#kp-submit"); btn.disabled = true; btn.textContent = "Menghantar…";
    const { data, error } = await sb.rpc("coop_apply", { p: {
      full_name: v("#kp-name"), nric: v("#kp-ic"), occupation: v("#kp-job"), address: v("#kp-address"),
      phone: v("#kp-phone"), email: v("#kp-email"), member_no: v("#kp-member"), signature: sig, consent: true,
    } });
    btn.disabled = false; btn.textContent = "Hantar";
    if (error) {
      const m = error.message || "";
      note(/Already registered/.test(m) ? "No. kad pengenalan ini sudah didaftarkan. Hubungi Setiausaha jika perlu membuat pembetulan."
        : /18 or older/.test(m) ? "Pemohon mesti berumur 18 tahun ke atas."
        : /date of birth|12 digits/.test(m) ? "No. kad pengenalan tidak sah."
        : /signature/.test(m) ? "Tandatangan terlalu kecil atau kosong. Sila lukis semula."
        : `Tidak berjaya dihantar: ${m}`, "error");
      return;
    }
    $("#kp-form").hidden = true;
    note("");
    $("#kp-done-text").textContent = `Maklumat ${v("#kp-name").toUpperCase()} telah direkodkan sebagai pemohon. Jumlah pemohon setakat ini: ${data?.count ?? "-"} orang. Terima kasih atas sokongan anda.`;
    $("#kp-done").hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
})();
