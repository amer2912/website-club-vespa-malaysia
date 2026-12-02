# Panduan persediaan: Sistem Keahlian VCM

Panduan ini menerangkan cara mengaktifkan **portal ahli** di `vespaclubmalaysia.com/ahli/`. Bila siap, ahli boleh:

- log masuk dengan emel (tiada kata laluan),
- **wajib** melengkapkan profil,
- melihat kad ahli digital,
- memperbaharui keahlian melalui **FPX (ToyyibPay)**.

AJK pula boleh melihat senarai ahli, membuat carian, mengeksport ke Excel dan merekod bayaran tunai atau pindahan bank.

> Sebelum langkah ini selesai, halaman `/ahli/` akan memaparkan mesej "coming soon" berserta pautan borang keahlian. Laman web tidak akan rosak.

**Anggaran masa:** 1 hingga 2 jam untuk persediaan dan ujian sandbox.

---

## Gambaran sistem

```
vespaclubmalaysia.com/ahli/   (GitHub Pages: halaman log masuk, profil, kad, renew)
        │
        ├── Supabase          (log masuk emel + pangkalan data ahli + 2 fungsi bayaran)
        │      ├── create-bill          → cipta bil ToyyibPay untuk ahli yang log masuk
        │      └── toyyibpay-callback   → sahkan bayaran dengan ToyyibPay, kemudian aktifkan keahlian
        │
        └── ToyyibPay         (bayaran FPX)
```

| Fail dalam repo | Fungsi |
|---|---|
| `supabase/migrations/001_membership.sql` | Jadual, peraturan keselamatan dan logik renew |
| `supabase/functions/create-bill/index.ts` | Fungsi cipta bil FPX |
| `supabase/functions/toyyibpay-callback/index.ts` | Fungsi pengesahan bayaran |
| `assets/js/supabase-config.js` | Alamat projek Supabase (diisi pada Langkah 4) |
| `ahli/index.html`, `ahli/admin.html`, `ahli/dashboard.html` | Portal ahli, panel AJK dan dashboard AJK |

**Peraturan keahlian:**
- Keahlian ikut **tahun kalendar** (1 Januari hingga 31 Disember, waktu Malaysia).
- **Ahli baharu RM130, renew RM60.** Boleh ditukar pada Langkah 10.
- Ahli yang masih aktif boleh bayar untuk tahun depan mulai **1 November**.
- Nombor ahli baharu diberi secara automatik selepas bayaran pertama, bermula dari **VCM-0519** (selepas nombor terakhir dalam master list, VCM-0518).

---

## Langkah 1: Cipta projek Supabase

1. Daftar atau log masuk di https://supabase.com guna **emel rasmi kelab**, contohnya `vespaclubmalaysia1946@gmail.com`.
2. Klik **New project**.
   - **Name:** `vcm-membership`
   - **Database password:** jana kata laluan yang kuat dan **simpan di tempat selamat**.
   - **Region:** **Southeast Asia (Singapore)**
   - **Plan:** Free (boleh naik taraf kemudian)
3. Tunggu 1 hingga 2 minit sehingga projek siap.
4. Hidupkan **2FA** pada akaun Supabase: Account → Security.

## Langkah 2: Cipta jadual pangkalan data

1. Di menu kiri, buka **SQL Editor** dan klik **New query**.
2. Buka fail [`supabase/migrations/001_membership.sql`](../supabase/migrations/001_membership.sql) di GitHub, klik ikon **Copy raw file**, kemudian tampal ke dalam SQL Editor.
3. Klik **Run**. Anda sepatutnya nampak mesej *Success. No rows returned*.

Kalau tertekan **Run** dua kali, tiada masalah. Fail ini selamat untuk dijalankan semula.

### 2b. Alat edit untuk AJK
Ulang langkah yang sama untuk fail kedua, [`supabase/migrations/002_admin_edit.sql`](../supabase/migrations/002_admin_edit.sql). Fail ini menambah tiga ciri pada panel AJK:
- butang **Edit** untuk mengubah nombor ahli, profil dan tarikh "Valid until";
- kaedah bayaran **Old Google Form**, untuk ahli yang sudah bayar melalui borang lama;
- senarai **Pre-registered**, untuk menambah ahli yang belum pernah log masuk.

### 2c. Yuran ahli baharu dan renew
Ulang langkah yang sama untuk fail ketiga, [`supabase/migrations/003_new_member_fee.sql`](../supabase/migrations/003_new_member_fee.sql). Fail ini menetapkan:
- **Ahli baharu: RM130.** Untuk orang yang tiada nombor ahli dan belum pernah bayar.
- **Renew: RM60.** Untuk ahli yang ada nombor ahli atau pernah bayar.
- Nombor ahli automatik diteruskan selepas nombor terakhir dalam master list (fail `005` menetapkan VCM-0519).

Portal memaparkan **kedua-dua** pilihan, tetapi hanya pilihan yang layak boleh ditekan. Jenis yuran ditentukan oleh pangkalan data, jadi ahli tidak boleh memilih sendiri atau menukar dirinya kepada "ahli lama".

### 2d. Profil penuh (maklumat sama seperti Google Form lama)
Ulang langkah yang sama untuk fail keempat, [`supabase/migrations/004_full_profile.sql`](../supabase/migrations/004_full_profile.sql). Fail ini menambah medan profil berikut:
- warganegara, NRIC atau pasport, jantina, umur, alamat;
- penerima (beneficiary): nama, NRIC dan hubungan;
- nombor pendaftaran Vespa (wajib), saiz baju, OKU, kelab tempatan, catatan;
- **akuan (declaration)**, yang wajib ditanda.

Medan **"VCM membership no."** yang diisi oleh ahli hanyalah **rujukan**. Ia tidak menukar nombor ahli sebenar dan tidak mempengaruhi yuran. AJK boleh melihatnya di panel admin (*claims VCM0123*) untuk disemak dengan master list. Selepas itu, AJK menetapkan nombor sebenar melalui **Edit**.

Selepas fail ini dijalankan, **semua ahli (termasuk AJK) akan diminta melengkapkan profil semula** pada log masuk seterusnya.

### 2e. Format nombor ahli dan import penuh
Ulang langkah yang sama untuk fail kelima, [`supabase/migrations/005_import_and_numbering.sql`](../supabase/migrations/005_import_and_numbering.sql). Fail ini:
- menyeragamkan nombor ahli kepada format master list, iaitu **`VCM-0442`**. Nombor yang ditaip sebagai `VCM0442` atau `vcm 442` akan disimpan sebagai `VCM-0442`;
- meneruskan nombor automatik selepas **VCM-0518**, jadi ahli baharu seterusnya mendapat **VCM-0519**;
- membolehkan senarai import (`member_import`) membawa **profil penuh** dan **bayaran yang sudah dibuat** (contohnya melalui Google Form). Ahli yang diimport akan nampak profil lengkap, kad aktif dan sejarah bayaran pada log masuk pertama.

Jalankan fail mengikut susunan `001` hingga `005`. Semuanya selamat untuk dijalankan semula, dan nombor ahli tidak akan berundur.

### 2f. Ahli baharu hujung tahun bayar untuk tahun depan (fail 011)
Mulai bulan pembaharuan dibuka (`settings.renewal_opens_month`, lalai November), **ahli baharu** yang membayar RM130 mendapat keahlian **hingga 31 Dis tahun depan**, bukan beberapa minggu sahaja. Ahli sedia ada tidak terjejas. Jalankan `supabase/migrations/011_new_member_next_year.sql`.

## Langkah 3: Tetapan log masuk emel

### 3a. Alamat laman
Buka **Authentication → URL Configuration**:
- **Site URL:** `https://vespaclubmalaysia.com/ahli/`
- **Redirect URLs:** tambah `https://vespaclubmalaysia.com/ahli/` dan `https://www.vespaclubmalaysia.com/ahli/`

### 3b. Templat emel (supaya ahli dapat kod 6 digit): buat SELEPAS 3c
Supabase hanya membenarkan templat diubah **selepas Custom SMTP (3c) disediakan**. Sebelum itu, emel lalai cuma mengandungi pautan **Sign in**. Pautan itu tetap boleh digunakan untuk log masuk, jadi anda boleh terus ke Langkah 4 dan menguji sistem dengan pautan dahulu.

Selepas 3c siap, buka **Authentication → Emails → Magic Link**, kemudian tukar kandungannya kepada:

- **Subject:** `Kod log masuk Vespa Club Malaysia`
- **Body:**
```html
<h2>Vespa Club Malaysia</h2>
<p>Kod log masuk anda:</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
<p>Atau tekan pautan ini: <a href="{{ .ConfirmationURL }}">Log masuk ke portal ahli</a></p>
<p>Kod ini sah untuk satu jam. Abaikan emel ini jika anda tidak meminta untuk log masuk.</p>
```
Gunakan templat yang sama untuk **Confirm signup**. Emel ini dihantar kepada ahli yang log masuk buat kali pertama.

### 3c. Penghantar emel (SMTP), WAJIB sebelum dibuka kepada ahli
Penghantar emel bawaan Supabase hanya sesuai untuk ujian. Had penghantarannya sangat rendah (beberapa emel sejam), dan ia mungkin hanya menghantar kepada ahli pasukan projek. Untuk ahli sebenar, sambungkan perkhidmatan emel percuma seperti **Resend** atau **Brevo**:

1. Daftar akaun di Resend (https://resend.com) atau Brevo (https://brevo.com).
2. Sahkan domain `vespaclubmalaysia.com`. Mereka akan beri beberapa rekod DNS untuk ditambah di **Squarespace → DNS**, sama seperti cara rekod GitHub Pages ditambah dulu.
3. Ambil maklumat SMTP (host, port, username, password) daripada akaun tersebut.
4. Di Supabase, buka **Authentication → Emails → SMTP Settings**, hidupkan **Custom SMTP**, dan isi:
   - **Sender email:** `noreply@vespaclubmalaysia.com`
   - **Sender name:** `Vespa Club Malaysia`
   - Host, port, username dan password daripada Resend atau Brevo.
5. Di **Authentication → Rate Limits**, semak had emel sejam dan naikkan jika perlu.

## Langkah 4: Sambungkan laman web ke Supabase

1. Di Supabase, salin dua nilai ini:
   - **Project URL**, contohnya `https://abcdefghijkl.supabase.co`. Ia boleh didapati di **Project Settings → Data API**, atau dengan menekan butang **Connect** di bahagian atas.
   - **Publishable key** (bermula dengan `sb_publishable_...`), di **Project Settings → API Keys**. Gunakan kunci baharu ini kerana kunci legacy (`anon`) akan ditamatkan pada awal 2027.
2. Di GitHub, buka [`assets/js/supabase-config.js`](../assets/js/supabase-config.js) dan klik ikon pensel ✏️.
3. Isi kedua-dua nilai:
```js
window.VCM_SUPABASE = {
  url: "https://abcdefghijkl.supabase.co",
  anonKey: "sb_publishable_...",
};
```
4. Klik **Commit changes**. Laman akan dikemas kini dalam 1 hingga 2 minit.

⚠️ **Jangan sekali-kali** letak **secret key** (`sb_secret_...`) atau kunci **service_role** dalam fail ini, atau di mana-mana tempat dalam repo. Publishable key memang dibenarkan untuk umum. Secret key pula boleh membuka semua data.

## Langkah 5: Jadikan AJK sebagai admin

Di **SQL Editor**, jalankan arahan ini (tukar kepada emel sebenar AJK):
```sql
insert into public.admins (email) values
  ('setiausaha@example.com'),
  ('bendahari@example.com');
```
AJK tersebut kemudian log masuk di `/ahli/` dengan emel yang sama. Butang **AJK dashboard** akan muncul di papan pemuka mereka. Hadkan akses admin kepada 2 hingga 3 orang sahaja.

**Peranan (selepas fail 007):** setiap admin ialah `editor` (boleh lihat dan ubah) atau `viewer` (lihat dan muat turun senarai sahaja; setiap perubahan ditolak oleh pangkalan data). Admin sedia ada menjadi editor.
```sql
-- tambah viewer, atau tukar peranan admin sedia ada
insert into public.admins (email, role) values ('nama@example.com', 'viewer')
on conflict (email) do update set role = excluded.role;

-- semak senarai admin
select email, role from public.admins order by role, email;
```
Jika fail 001 hingga 005 dijalankan semula pada masa hadapan, jalankan 007 semula selepasnya supaya akses viewer kekal.

## Langkah 6: Import ahli sedia ada (pilihan)

Langkah ini membolehkan ahli lama terus nampak nombor ahli dan tarikh luput mereka pada kali pertama log masuk.

1. Sediakan fail CSV dengan lajur berikut (baris pertama ialah tajuk):
```
email,member_no,full_name,phone,expires_on,joined_on
ali@gmail.com,VCM0012,Ali Bin Abu,0123456789,2026-12-31,2019-08-02
```
   - `expires_on`: `2026-12-31` untuk ahli yang aktif bagi 2026. Biarkan kosong untuk ahli yang belum bayar.
   - Tarikh mesti dalam format `YYYY-MM-DD`.
2. Di Supabase, buka **Table Editor → member_import → Insert → Import data from CSV**.
3. Fail `005` menetapkan nombor ahli baharu bermula dari **VCM-0519**. Sistem juga melangkau nombor yang sudah diambil secara automatik.

## Panel AJK: kemas kini ahli secara manual

Buka portal dan tekan **AJK dashboard**. Dari situ, tekan **Senarai ahli & bayaran** untuk ke panel admin. Di panel admin anda boleh buat perkara berikut.

| Mahu buat | Cara |
|---|---|
| Beri atau tukar nombor ahli | Tekan **Edit** pada baris ahli, isi **Member no.**, kemudian **Save changes**. Sistem menolak nombor yang sudah digunakan orang lain. |
| Tanda ahli **sudah bayar 2026** (melalui Google Form lama) | Tekan **Payment**, pilih tahun `2026`, kaedah **Old Google Form**, dan isi jumlah (RM0 jika tidak tahu). Status akan menjadi Active hingga 31 Dis 2026, dan bayaran itu tercatat dalam sejarah. |
| Tanda ahli **belum bayar** (betulkan kesilapan) | Tekan **Edit**, **kosongkan** tarikh **Valid until**, kemudian **Save changes**. |
| Tambah ahli yang **belum log masuk** | Di bahagian **Pre-registered**, tekan **Add member** dan isi emel, nombor ahli serta tarikh sah. Bila ahli itu log masuk kali pertama dengan emel tersebut, semua maklumat ini terus dipindahkan ke akaunnya. |
| Rekod bayaran tunai atau pindahan bank | Tekan **Payment** dan pilih **Cash** atau **Bank transfer**. |

### Dashboard AJK (`/ahli/dashboard`)

Ringkasan keahlian yang dikira terus daripada pangkalan data setiap kali halaman dibuka. Ahli yang didaftarkan oleh AJK tetapi belum log masuk portal turut dikira.

| Bahagian | Maksud |
|---|---|
| Nombor di atas | Ahli aktif tahun ini, ahli yang belum renew (bayar tahun lepas tetapi belum tahun ini), ahli baharu, jumlah yuran untuk tahun ini, dan ahli yang sudah renew awal untuk tahun depan. Tekan **Belum renew** untuk terus ke senarai nama. |
| Keahlian tamat pada tahun | Setiap ahli dikira sekali, ikut tahun keahlian mereka tamat. Kelabu bermaksud sudah tamat, biru bermaksud masih aktif. Tekan satu tahun untuk lihat nama. |
| Bayaran ikut bulan | Bilangan bayaran pembaharuan dan ahli baharu bagi setiap bulan tahun ini. |
| Ahli aktif ikut negeri | Diambil daripada profil ahli. |
| Senarai untuk dihubungi | Pilih senarai (belum renew, belum log masuk, profil belum lengkap, belum pernah bayar). Butang **WhatsApp** membuka mesej yang sudah siap ditulis. Senarai boleh dimuat turun sebagai CSV, atau nombor telefon boleh disalin sekali gus. |


### Rekod lama dan status ikut perlembagaan (fail 006)

Jalankan `supabase/migrations/006_archive_and_followup.sql` dalam SQL Editor, kemudian fail data rekod lama (`5-rekod-lama.sql`, tidak disimpan dalam repository kerana mengandungi data peribadi). Kedua-duanya selamat dijalankan semula.

| Bahagian | Maksud |
|---|---|
| Rekod lama | Ahli lama yang belum boleh log masuk (tiada emel, "Left Group", atau rekod perlu disemak). Hanya AJK boleh lihat. Tekan **Kemaskini** untuk betulkan nama, telefon, emel, tahun terakhir bayar dan catatan. **Tambah rekod lama** untuk ahli yang dijumpai kemudian. |
| Pindah ke pra-daftar | Bila AJK dapat emel ahli lama, isi emel dan tekan **Pindah ke pra-daftar**. Bila ahli itu log masuk, dia terus dapat nombor lamanya dan dikenakan yuran pembaharuan. |
| Status ikut perlembagaan | Aktif; tertunggak 1, 2 atau 3 tahun; terhenti (tunggakan lebih 3 tahun); tiada rekod bayaran. Dikira daripada tahun terakhir bayar. |
| Notis hutang | Tarikh notis dihantar dan catatan AJK, untuk setiap nombor ahli. Selepas menekan **WhatsApp** pada senarai tertunggak, dashboard menawarkan untuk merekod tarikh notis hari ini. |
| Akaun yang menuntut nombor lama | Ahli lama yang daftar sendiri dan menaip nombor lama mereka. Sahkan di **Senarai ahli & bayaran** → **Edit** → isi **Member no.** sebelum mereka bayar, supaya yuran pembaharuan dikenakan. |

## Langkah 7: Akaun ToyyibPay (mula dengan sandbox)

1. Daftar akaun **sandbox** di https://dev.toyyibpay.com.
2. Cipta **Category**, contohnya `Yuran Keahlian VCM`, dan catat **Category Code**.
3. Dapatkan **User Secret Key** daripada menu akaun atau profil.

Sandbox ialah persekitaran ujian dan tiada wang sebenar terlibat. Selepas semua ujian berjaya, ulang langkah ini di https://toyyibpay.com (akaun sebenar). Akaun sebenar perlu didaftarkan atas nama kelab, dengan dokumen ROS dan akaun bank kelab.

## Langkah 8: Pasang fungsi bayaran (Edge Functions)

### 8a. Rahsia (secrets)
Di Supabase, buka **Edge Functions → Secrets** dan tambah:

| Name | Value |
|---|---|
| `TOYYIBPAY_SECRET_KEY` | User Secret Key ToyyibPay |
| `TOYYIBPAY_CATEGORY_CODE` | Category Code |
| `TOYYIBPAY_BASE_URL` | `https://dev.toyyibpay.com` (sandbox). Tukar ke `https://toyyibpay.com` bila live. |
| `TOYYIBPAY_PAYMENT_CHANNEL` | Pilihan. `0` = FPX sahaja (lalai), `2` = FPX dan kad kredit/debit, `1` = kad sahaja. Kad mesti diaktifkan dalam akaun ToyyibPay dahulu. Biarkan `TOYYIBPAY_CHARGE_TO_CUSTOMER` kosong (kelab tanggung caj) supaya jumlah bayaran sama dengan bil. |
| `SITE_URL` | `https://vespaclubmalaysia.com` |

### 8b. Fungsi `create-bill`
1. Buka **Edge Functions → Deploy a new function → Via Editor**.
2. Namakan fungsi `create-bill`. Nama mesti tepat.
3. Padam kod contoh, kemudian tampal kandungan [`supabase/functions/create-bill/index.ts`](../supabase/functions/create-bill/index.ts).
4. Klik **Deploy**.

### 8c. Fungsi `toyyibpay-callback`
1. Ulang langkah 8b dengan nama `toyyibpay-callback` dan fail [`supabase/functions/toyyibpay-callback/index.ts`](../supabase/functions/toyyibpay-callback/index.ts).

### 8d. Matikan "Verify JWT" untuk KEDUA-DUA fungsi
Untuk setiap fungsi (`create-bill` dan `toyyibpay-callback`), buka **Details** atau tetapan fungsi, kemudian **matikan "Enforce JWT Verification"** (Verify JWT) dan simpan.

- `toyyibpay-callback`: ToyyibPay tidak boleh menghantar token log masuk Supabase. Fungsi ini tetap selamat kerana ia sentiasa menyemak semula status bayaran dengan ToyyibPay sebelum mengaktifkan keahlian.
- `create-bill`: semakan JWT automatik Supabase tidak serasi dengan kunci API baharu (`sb_publishable_` / `sb_secret_`). Fungsi ini tetap selamat kerana ia **menyemak sendiri** token log masuk ahli dengan Supabase Auth, dan menolak permintaan yang tidak log masuk.

Fungsi-fungsi ini mengambil kunci projek daripada Supabase secara automatik, jadi anda tidak perlu menambah kunci secara manual. Jika suatu hari log fungsi menunjukkan *"Server keys are not configured"*, tambah secret `VCM_SECRET_KEY` dengan nilai **secret key** (`sb_secret_...`) daripada **Project Settings → API Keys**.

## Langkah 9: Uji dengan sandbox

1. Buka `https://vespaclubmalaysia.com/ahli/` dan log masuk dengan emel anda.
2. Profil wajib akan keluar. Isi dan simpan.
3. Di papan pemuka, klik **Pay with FPX**. Anda akan dibawa ke halaman ToyyibPay sandbox.
4. Bayar menggunakan bank ujian yang disediakan dalam sandbox.
5. Anda akan kembali ke portal. Semak bahawa:
   - mesej *Payment received* keluar,
   - kad menunjukkan **Active** dan ada nombor ahli,
   - *Payment history* menyenaraikan bayaran tersebut.
6. Log masuk sebagai AJK admin. Pastikan ahli tadi ada dalam senarai, kemudian cuba **Record payment** dan **Export to Excel**.

Kalau ada masalah, buka **Edge Functions → (nama fungsi) → Logs** untuk melihat ralat. Butiran API ToyyibPay (nama medan, format jawapan) disemak semasa pembinaan berdasarkan dokumentasi awam mereka. Ujian sandbox inilah yang mengesahkan semuanya berfungsi dengan akaun sebenar.

## Langkah 10: Go live

1. Daftar akaun ToyyibPay **sebenar** atas nama kelab, cipta Category, dan ambil Secret Key yang baharu.
2. Kemas kini secrets: `TOYYIBPAY_BASE_URL` = `https://toyyibpay.com`, beserta `TOYYIBPAY_SECRET_KEY` dan `TOYYIBPAY_CATEGORY_CODE` yang baharu.
3. Untuk tukar **yuran** atau **bulan renew dibuka**, buka **Table Editor → settings**:
   - `new_member_fee_cents`: yuran ahli baharu, dalam sen. `13000` = RM130.00.
   - `fee_cents`: yuran renew, dalam sen. `6000` = RM60.00.
   - `renewal_opens_month`: `11` = November.
4. Umumkan portal kepada ahli. 🎉

## Langkah 11: Pastikan projek percuma tidak di-pause

Pada pelan percuma, Supabase akan pause projek yang tiada aktiviti selama 7 hari. Gunakan **cron-job.org** (percuma) untuk "mengetuk" projek setiap 3 hari:

1. Daftar di https://cron-job.org dan klik **Create cronjob**.
2. Isi:
   - **URL:** `https://<PROJECT-REF>.supabase.co/rest/v1/rpc/ping`
   - **Schedule:** setiap 3 hari
   - **Advanced → Request method:** `POST`
   - **Headers:** `apikey: <publishable key>` dan `Content-Type: application/json`
   - **Request body:** `{}`
3. Simpan, dan hidupkan notifikasi emel jika gagal.

Fungsi `ping` cuma memulangkan "ok", dan tidak membaca atau mengubah data ahli.

## Langkah 12: Backup dan keselamatan

- **Setiap bulan**, log masuk sebagai admin dan klik **Export to Excel (CSV)**. Simpan fail itu dalam **Google Drive kelab**, bukan di GitHub kerana repo ini public. Pelan percuma tiada backup automatik.
- Hidupkan 2FA pada akaun Supabase, GitHub, ToyyibPay dan Gmail kelab.
- Jangan kongsi senarai ahli dalam group WhatsApp.
- Bila ahli semakin ramai, pertimbangkan pelan **Supabase Pro** (lebih kurang USD25 sebulan). Pelan ini ada backup harian dan projek tidak akan di-pause.

---

## Soalan lazim

**Ahli tidak menerima emel kod.**
Minta ahli semak folder Spam atau Promotions. Pastikan Custom SMTP (Langkah 3c) sudah disediakan. Di Supabase, semak **Authentication → Logs** untuk sebarang ralat.

**Ahli sudah bayar tetapi status masih belum aktif.**
Minta ahli muat semula halaman portal. Kalau masih belum aktif, semak **Edge Functions → toyyibpay-callback → Logs**. Pastikan Verify JWT untuk fungsi tersebut sudah dimatikan (Langkah 8c). AJK juga boleh merekod bayaran secara manual di panel admin.

**Ahli tukar emel.**
Buka **Authentication → Users**, cari pengguna tersebut, dan kemas kini emelnya. Kemudian kemas kini juga lajur `email` dalam jadual `members`.

**Bagaimana nak buang akses admin?**
Jalankan arahan ini di SQL Editor:
```sql
delete from public.admins where email = 'emel@example.com';
```

## Jualan tiket acara (fail 008)

Laman web boleh menjual **tiket + baju** untuk acara VCM atau acara rakan penganjur, contohnya ISD 2.0. Pembeli **tidak perlu log masuk**. Bayaran masuk **terus ke akaun ToyyibPay penganjur**.

| Halaman | Kegunaan |
|---|---|
| `/acara/isd2026` | Halaman jualan: maklumat acara, borang (nama, telefon, emel, jenis motor, model, saiz baju) dan butang bayar |
| `/acara/tiket?code=…` | Tiket pembeli dengan kod QR. Pautan ini dihantar dalam emel resit ToyyibPay. |
| `/acara/kaunter` | Untuk penganjur dan AJK: imbas QR, tanda hadir, serah baju, cari pembeli, ringkasan ikut saiz dan tinjauan minat, muat turun CSV |

### Persediaan satu kali
1. **SQL Editor:** jalankan `supabase/migrations/008_events.sql`. Fail ini sudah termasuk tinjauan pilihan "berminat menyertai". Kalau versi lama 008 pernah dijalankan, jalankan juga `009_event_interests.sql`.
2. **Edge Functions:** cipta dua fungsi baharu, `event-checkout` dan `event-callback`, dengan kod dari `supabase/functions/`. **Matikan "Verify JWT"** untuk kedua-duanya.

### Setiap acara
1. Jalankan SQL acara: satu baris dalam `events` dan emel penganjur dalam `event_staff`. Contoh: fail `2-acara-isd2026.sql` yang diberi berasingan.
   Tinjauan pilihan (contohnya Scooter Show dan Dyno) ditetapkan dalam lajur `interest_options`.
2. Penganjur log masuk ke akaun **ToyyibPay mereka** dan cipta **Category**. Mereka perlukan **Category Code** dan **User Secret Key**.
3. Masukkan **User Secret Key** penganjur di **Edge Functions → Secrets** dengan nama yang ditetapkan dalam SQL, contohnya `EVENT_TOYYIBPAY_ISD2026`. Jangan kongsi kunci ini dalam group chat. Sebaiknya penganjur sendiri yang menaipnya, atau hantar secara peribadi kepada seorang AJK sahaja. Selepas acara, penganjur boleh menukar kunci di ToyyibPay.
4. Masukkan **Category Code** dengan SQL: `update public.events set toyyibpay_category_code = '…' where id = '…';`. Jualan hanya dibuka selepas kunci dan Category Code kedua-duanya ada.
5. **Uji RM1** dahulu (arahan ada dalam fail SQL acara), kemudian pulangkan harga asal.

### Saiz "Custom" (fail 010)
Pembeli yang memilih saiz **Custom** wajib mengisi ukuran ketiak (pit) atau dada. Ukuran itu dipaparkan di kaunter dan dalam CSV (lajur `size_note`).
- Tambah saiz Custom: `update public.events set sizes = array_append(sizes, 'Custom') where id = 'isd-2026' and not ('Custom' = any (sizes));`
- Hentikan tempahan Custom (contohnya bila tukang jahit perlukan senarai akhir): `update public.events set size_stock = size_stock || '{"Custom": 0}' where id = 'isd-2026';`

### Akaun kaunter dengan username dan kata laluan
Petugas boleh log masuk ke `/acara/kaunter` dengan **username dan kata laluan**, tanpa emel kod. Username `isd1` menjadi alamat dalaman `isd1@kaunter.vespaclubmalaysia.com`. Tiada emel dihantar ke alamat ini.

1. **SQL Editor** (buat dahulu, supaya akaun ini tidak dikira sebagai ahli):
   ```sql
   insert into public.event_staff (event_id, email) values ('isd-2026', 'isd1@kaunter.vespaclubmalaysia.com') on conflict do nothing;
   ```
2. **Authentication → Users → Add user → Create new user**: emel `isd1@kaunter.vespaclubmalaysia.com`, kata laluan sekurang-kurangnya 8 aksara, dan tandakan **Auto Confirm User**.
3. Selepas acara, padam akaun itu di **Authentication → Users**, dan barisnya dalam `event_staff`.

### Keselamatan
- Penganjur hanya nampak pembeli **acara mereka sendiri**. Mereka tak nampak data ahli VCM, dan akaun mereka tidak dikira sebagai ahli.
- AJK editor boleh menjalankan kaunter untuk semua acara. AJK viewer hanya boleh melihat.
- Setiap bayaran disahkan semula dengan ToyyibPay, dan jumlahnya mesti tepat, sebelum tiket diberi nombor (contohnya ISD-0001, yang juga nombor cabutan bertuah).
- QR hanya mengandungi kod rawak. Setiap serahan baju direkodkan siapa dan bila, dan baju tak boleh dituntut dua kali.

### Harga ahli untuk acara (fail 012)
Acara boleh ada harga lebih rendah untuk **ahli VCM aktif**, contohnya Vespa Day 2026: RM50 biasa, RM40 ahli.

- **Siapa layak:** keahlian masih sah pada tarikh acara (termasuk yang sudah renew untuk tahun depan), profil ahli lengkap, dan ahli log masuk ke portal ahli dengan emel dalam rekod keahlian.
- **Had:** satu pesanan harga ahli bagi setiap ahli untuk setiap acara. Pek tambahan untuk orang lain dibeli pada harga biasa (buang tanda "Member price" di borang). Pesanan harga ahli yang tidak dibayar dilepaskan semula selepas 30 minit.
- **Keselamatan:** harga ditentukan di pangkalan data. Fungsi `event-checkout` mengesahkan log masuk ahli dengan Supabase Auth sebelum menghantar ID ahli ke pangkalan data; pelayar tidak boleh menukar harga.
- **Cara aktifkan:** jalankan `supabase/migrations/012_event_member_price.sql` sekali, deploy semula `event-checkout`, kemudian:
  ```sql
  update public.events set member_price_cents = 4000 where id = 'vespa-day-2026';
  ```
- **Aliran ahli:** halaman acara → "Log in for member price" → portal ahli (kod 6 digit; profil diminta jika belum lengkap; ahli yang tamat boleh renew dahulu) → dibawa kembali ke halaman acara dengan harga ahli.
- **Pertanyaan biasa ahli:**
  - *Harga masih RM50 selepas log masuk:* ahli guna emel lain daripada rekod keahlian, atau keahlian tamat sebelum tarikh acara. Semak di halaman admin portal.
  - *Kod tidak sampai:* semak folder spam/promotions, tunggu 1 minit, tekan "resend".

## Borang & baucar bayaran (fail 020)
AJK boleh isi **baucar bayaran** di `ahli/borang.html` (butang "Borang & Baucar" di halaman Members). Setiap baucar mendapat nombor automatik `VCM-PV-<tahun>-<nombor>` dan satu **pautan tandatangan peribadi** untuk setiap orang:

- **Checker** (Pengerusi, Setiausaha, Penolong Bendahari atau nama lain) menyemak dan meluluskan.
- **Penerima** wang menandatangani akuan terima bayaran (boleh isi No. K/P).

### Persediaan satu kali
1. **SQL Editor:** jalankan `supabase/migrations/020_documents_vouchers.sql`. Perlu fail 007 sudah dijalankan. Selamat dijalankan semula.
2. Tiada Edge Function baharu. Laman `borang/` sudah termasuk dalam arahan build Netlify.

### Cara guna
1. Log masuk portal ahli dengan emel AJK, buka **Borang & Baucar**, klik **+ Baucar bayaran baharu**.
2. Isi penerima, butiran dan amaun (boleh banyak baris), kaedah dan rujukan bayaran, dan pilih Checker.
3. Klik **Simpan & dapatkan pautan**. Tekan **WhatsApp** (mesej siap ditulis) atau **Salin** untuk setiap orang.
4. Penerima pautan buka di telefon, semak baucar, taip nama, lukis tandatangan dengan jari dan tekan **Hantar tandatangan**. Tiada log masuk diperlukan.
5. Status bertukar kepada **Lengkap** selepas semua menandatangani. Tekan **Cetak / Simpan PDF** untuk fail kewangan. Penerima juga boleh simpan PDF dari pautan mereka.

### Peraturan (dikuatkuasakan oleh pangkalan data)
- Hanya AJK **editor** boleh cipta atau batalkan baucar. AJK **viewer** boleh lihat dan cetak sahaja.
- Setiap pautan boleh ditandatangani **sekali sahaja**. Baucar yang **dibatalkan** tidak boleh ditandatangani lagi.
- Pautan ialah kunci: sesiapa yang memegangnya boleh menandatangani bagi pihak orang itu. Hantar terus kepada orang berkenaan sahaja.
- Nama dan masa setiap tandatangan direkodkan. Baucar tidak boleh diubah selepas disimpan; jika tersilap, batalkan dan buat baharu.

### Invois dan resit (fail 021)
Jalankan `supabase/migrations/021_invoices_receipts.sql` selepas 020. Selamat dijalankan semula.

- **Invois** (`VCM-INV-<tahun>-<nombor>`): butang **+ Invois**. Isi bill-to, perkara, butiran (kuantiti x harga seunit) dan tarikh akhir bayaran. Tiada tandatangan. Invois memaparkan maklumat akaun Maybank kelab dan "SST: Tiada".
- **Pautan pelanggan:** setiap invois dan resit ada pautan `borang/lihat.html?code=...` untuk pelanggan lihat dan simpan PDF. Butang **WhatsApp** dan **Emel** menyediakan mesej siap.
- **Tandakan dibayar:** buka invois, tekan **Tandakan dibayar**, isi tarikh, kaedah dan rujukan. Tandakan "Jana resit sekali" untuk terus mendapat resit `VCM-RES` bagi invois itu.
- **Resit** (`VCM-RES-<tahun>-<nombor>`): butang **+ Resit** untuk wang yang diterima tanpa invois (cth. jualan merchandise). Barang percuma: harga 0.
- **Penomboran 2026** bersambung dari dokumen kertas: VCM-INV-2026-001 (Clikcomm) dan VCM-RES-2026-001 sudah digunakan, jadi sistem mula dari 002.
- Status invois: **Belum bayar**, **Lewat bayar** (selepas tarikh akhir), **Dibayar** atau **Dibatalkan**.

### Perjanjian platform untuk penganjur luar (fail 022)
Jalankan `supabase/migrations/022_agreements.sql` selepas 021. Selamat dijalankan semula.

Untuk kelab atau syarikat lain yang mahu menjual tiket atau baju acara melalui laman web VCM. Klik **+ Perjanjian** dan isi:
- maklumat penganjur dan wakilnya
- butiran acara dan tempoh jualan
- fi platform (lalai **RM1.00 setiap transaksi berjaya**, ditanggung penganjur)
- tempoh bayaran kepada penganjur (lalai 7 hari bekerja selepas acara)
- akaun bank penganjur

Nombor `VCM-AGR-<tahun>-<nombor>` diberi automatik. Dua pautan tandatangan dijana, satu untuk **wakil penganjur** (dengan No. K/P) dan satu untuk **wakil VCM**. Status menjadi **Berkuat kuasa** selepas kedua-dua pihak menandatangani.

Terma utama:
- wang pembeli dikutip ke akaun VCM dan dibayar kepada penganjur selepas acara, tolak fi platform, caj gateway dan pemulangan wang
- penganjur bertanggungjawab ke atas acara, barangan, penghantaran dan polisi pemulangan wang
- data pembeli dilindungi di bawah PDPA 2010
- nama dan logo VCM tidak boleh digunakan tanpa kebenaran
- had tanggungan VCM ialah jumlah fi yang diterima

Ruang **Syarat tambahan** boleh digunakan untuk projek perintis (cth. fi dikecualikan). Teks perjanjian ada dalam `assets/js/doc-render.js` (fungsi `agreement`). **Semak teks ini dengan peguam sebelum digunakan.**

### Jenis borang lain kemudian
Jadual `documents` dan `document_signers` dibina untuk borang lain juga (contoh: akuan terima elaun crew, surat lantikan vendor, tuntutan perbelanjaan). Tambah jenis baharu dalam `doc_prefix()` dan kekangan `documents_doc_type_check` dalam SQL, kemudian bina borangnya dalam `assets/js/borang.js` dan susun atur cetaknya dalam `assets/js/doc-render.js`.

## Borang pemohon koperasi (fail 023)
Versi dalam talian bagi **Lampiran C, Jadual Pertama (Peraturan-Peraturan Koperasi 2010): Senarai Pemohon**.

1. **SQL Editor:** jalankan `supabase/migrations/023_coop_applicants.sql` (perlu fail 007). Selamat dijalankan semula.
2. Kongsi pautan **vespaclubmalaysia.com/borang/koperasi.html**. Butang **Salin pautan borang** ada di halaman AJK.
3. Pemohon isi nama penuh, No. K/P, pekerjaan, alamat rumah, telefon, emel (pilihan) dan no. ahli VCM (pilihan), lukis tandatangan, dan tandakan persetujuan. Umur dikira sendiri daripada No. K/P.
4. AJK buka **Borang & Baucar → Pemohon Koperasi** (`ahli/koperasi.html`) untuk melihat senarai, **Export Excel (CSV)**, atau **Cetak Jadual Pertama**. Cetakan ikut susun atur borang rasmi: A4 melintang, 10 pemohon setiap muka surat, berserta tandatangan. Isi nama dan alamat berdaftar koperasi di atas senarai sebelum mencetak.

Peraturan pangkalan data:
- satu No. K/P sekali sahaja
- pemohon mesti 18 tahun ke atas
- tandatangan dan persetujuan wajib
- orang awam tidak boleh membaca senarai
- hanya AJK editor boleh memadam entri

Nama koperasi: **Koperasi Vespa Jengka Berhad**. Untuk menukarnya, edit `COOP_NAME` di atas `assets/js/koperasi.js` dan tajuk dalam `borang/koperasi.html`.
