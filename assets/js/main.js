/* =========================================================
   Vespa Club Malaysia — site script
   ---------------------------------------------------------
   To add / update an event, edit the EVENTS list below.
   Events move from "Upcoming" to "Past" automatically
   once their date has passed (Malaysia time).
   To postpone an event, add  status: "postponed"  to it:
   it stays listed with a "Postponed" tag, but is skipped
   by the "Next on the calendar" countdown.
   ========================================================= */

const VCM = {
  membershipForm: "/ahli/", // member portal: join or renew online
  // The club email is kept in two parts and joined in the browser, so simple
  // address-harvesting bots reading the page source do not pick it up.
  emailParts: ["vespaclubmalaysia1946", "gmail.com"],
  facebook: "https://www.facebook.com/vespaclubmalaysia/",
  instagram: "https://www.instagram.com/vespaclubmalaysia/",
};

const EVENTS = [
  {
    title: "Selangor Scooter Phobia Track Day",
    subtitle: "Vol. 1",
    date: "2026-11-07",
    status: "postponed",
    place: "Horizon Beranang Circuit, Selangor",
    image: "assets/img/event-scooter-phobia-2026.jpg",
    summary: "A full day on track at Horizon Beranang Circuit, with open categories for scooters of every class. Riders must bring full racing gear, and transponders are used for timing.",
  },
  {
    title: "Timeless Scooter Ride",
    subtitle: "2026 · V.1",
    date: "2026-11-13",
    place: "Seri Nipah, Bachok, Kelantan",
    image: "assets/img/event-timeless-scooter-ride-2026.jpg",
    whatsapp: "010-9277076",
    summary: "A scooter ride to the coast of Bachok, Kelantan. Contact the organiser on WhatsApp for details and registration.",
  },
  {
    title: "Vespa Day 2026",
    subtitle: "80th Anniversary",
    date: "2026-11-28",
    place: "Putrajaya Challenge Park, Putrajaya",
    image: "assets/img/events/vespaday2026-poster-v2.jpg",
    tickets: "acara/vespa-day-2026.html",
    ticketLabel: "Sold out · Event details",
    posterBg: "linear-gradient(#476364, #31494b)",
    summary: "Celebrating 80 years of Vespa, 4 PM to 10 PM. Free entrance for everyone, with the Putrajaya Ride, lucky draws and live music. The Anniversary Pack is sold out; official Vespa merchandise is on sale at the Vespa booth at the venue.",
  },
  {
    title: "Italian Scooter Day",
    subtitle: "2.0",
    date: "2026-11-29",
    place: "Bukit Jalil Stadium, Kuala Lumpur",
    image: "assets/img/events/isd2026-poster.jpg",
    tickets: "acara/isd2026.html",
    ticketLabel: "Buy Official T-shirt",
    summary: "Scooter gathering, dyno battle, scooter show and lifestyle exhibition, with a Vespa S125 as the grand lucky draw prize. Official 250gsm T-shirt: RM80, with automatic entry to the Scooter Show and lucky draw.",
  },
  {
    title: "Vespa Meet & Gathering",
    subtitle: "2026",
    date: "2026-12-20",
    place: "Tok Gindo Campsite",
    image: "assets/img/events/vespa-gathering-2026-poster.jpg",
    tickets: "acara/vespa-gathering-2026.html",
    ticketLabel: "Register · Daftar",
    whatsapp: "013-401 4645",
    summary: "A Sunday by the river, 12 PM to 6 PM: barbecue, river dip and time with the Vespa community, plus the Anugerah Seri Setia VCM and a lucky draw. RM30, or RM20 for VCM members, food and entry included. Open to classic and modern Vespa owners; 150 places only.",
  },
  {
    title: "Monsoon Ride to Setiu",
    subtitle: "Musim Ubi",
    date: "2026-12-26",
    place: "Dataran Rhu Sepuluh, Setiu, Terengganu",
    image: "assets/img/events/monsoon-ride-setiu-2026.jpg",
    whatsapp: "019-952 2431",
    summary: "A monsoon-season ride to the coast of Setiu with Terengganu Klasik and Vespa Club Malaysia: culture, festival and gathering at Dataran Rhu Sepuluh. Person in charge: Abdul Kadir, WhatsApp 019-952 2431.",
  },
  {
    title: "Monsoon Calling VesRide & Camping",
    subtitle: "by Vespa Samarahan",
    date: "2027-01-09",
    dateLabel: "9–10 January 2027",
    place: "Pantai Tanjong Kembang, Kabong, Sarawak",
    image: "assets/img/events/monsoon-calling-kabong-2027.jpg",
    whatsapp: "019-808 3140",
    summary: "A touring ride from Samarahan to the beach at Kabong over the new bridges, with camping, a beach dip, the Vespa Challenge, Rider Challenge (cash prizes) and a barbecue. Riders from Sabah are joining too. Food, campsite entry and rest area included; fee to be announced. Open to classic and modern Vespa, and other bikes are welcome. Enquiries: Joseph, WhatsApp 019-808 3140.",
  },
  {
    title: "Two Wheel Gusto × Motor Muter",
    subtitle: "Ride · Camp · Brotherhood",
    date: "2027-01-15",
    dateLabel: "15–17 January 2027",
    place: "Jiwa Campsite, Air Terjun Sungai Pandan, Kuantan",
    image: "assets/img/events/two-wheel-gusto-motor-muter-2027.jpg",
    whatsapp: "014-608 6925",
    summary: "Three days of riding and camping by the Sungai Pandan waterfall: belumbe dala hutan, live band and DJ spin, campfire and chill. Bring your own tent and gear. Booking and details: TWG 014-608 6925 (Nikman), MM 011-3777 1967 (Mazli).",
  },
  {
    title: "SLP 2.0 Nature Escape",
    subtitle: "Different Rides, One Tribe",
    date: "2027-01-30",
    dateLabel: "30–31 January 2027",
    place: "Sedim, Kedah",
    image: "assets/img/events/slp-2-nature-escape-2027.jpg",
    summary: "A two-day nature escape in Sedim, Kedah for riders of every kind of scooter. More details soon.",
  },
  {
    title: "Vespa ke Puncak Kinabalu",
    subtitle: "2025",
    date: "2025-01-01",
    dateLabel: "2025",
    place: "Mount Kinabalu, Sabah",
    image: "assets/img/kinabalu-2025-flag.jpg",
    summary: "VCM members flew the Jalur Gemilang at the summit of Mount Kinabalu with a Vespa.",
  },
  {
    title: "Vespa Day",
    subtitle: "2024",
    date: "2024-06-29",
    place: "Bandar Malaysia, Sungai Besi",
    image: "assets/img/vespa-day-2024.jpg",
    summary: "Celebrating Vespa since 1946 with Vespa, music, food and drink, from 2 PM to 10 PM.",
  },
  {
    title: "Vespa Day",
    subtitle: "2020",
    date: "2020-01-01",
    dateLabel: "2020",
    place: "Malaysia",
    image: "assets/img/hero-ride.jpg",
    summary: "Vespa riders filled the streets together to celebrate Vespa Day.",
  },
];

/* ---------- helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const MYT = "+08:00";
const startOf = (d) => new Date(`${d}T00:00:00${MYT}`);
const endOf = (d) => new Date(`${d}T23:59:59${MYT}`);
const fmtDate = (ev) =>
  ev.dateLabel ||
  startOf(ev.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const ICON = {
  cal: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="1"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  pin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  phone: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  arrow: '<svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M0 6h16M11 1l5 5-5 5"/></svg>',
};

// "010-9277076" -> "https://wa.me/60109277076"
const waLink = (n) => `https://wa.me/6${String(n).replace(/\D/g, "")}`;
const isPostponed = (e) => e.status === "postponed";

function splitEvents(now = new Date()) {
  const scheduled = EVENTS.filter((e) => !isPostponed(e));
  const upcoming = scheduled.filter((e) => endOf(e.date) >= now).sort((a, b) => startOf(a.date) - startOf(b.date));
  const past = scheduled.filter((e) => endOf(e.date) < now).sort((a, b) => startOf(b.date) - startOf(a.date));
  const postponed = EVENTS.filter(isPostponed);
  return { upcoming, past, postponed };
}

function cardHTML(ev, isPast) {
  const postponed = isPostponed(ev);
  const tag = postponed ? "Postponed" : isPast ? "Past event" : "Upcoming";
  const tagClass = postponed ? "card__tag--postponed" : isPast ? "card__tag--past" : "";
  return `
    <article class="card reveal">
      <div class="card__media">
        <img src="${esc(ev.image)}" alt="${esc(ev.title)} ${esc(ev.subtitle || "")} poster" loading="lazy">
        <span class="card__tag ${tagClass}">${tag}</span>
      </div>
      <div class="card__body">
        <div class="card__date">${postponed ? "Postponed · New date TBA" : esc(fmtDate(ev))}</div>
        <h3>${esc(ev.title)} ${ev.subtitle ? `<span class="muted">${esc(ev.subtitle)}</span>` : ""}</h3>
        <p>${esc(ev.place)}</p>
        ${ev.tickets && !isPast ? `<p><a class="btn btn--small" href="${esc(ev.tickets)}">${esc(ev.ticketLabel || "Buy ticket")} ${ICON.arrow}</a></p>` : ""}
        ${ev.whatsapp && !isPast ? `<p><a class="card__contact" href="${waLink(ev.whatsapp)}" target="_blank" rel="noopener">${ICON.phone} WhatsApp ${esc(ev.whatsapp)}</a></p>` : ""}
      </div>
    </article>`;
}

function featuredHTML(ev) {
  return `
    <div class="featured-event">
      <figure class="featured-event__poster reveal" style="margin:0">
        <img src="${esc(ev.image)}" alt="${esc(ev.title)} poster">
      </figure>
      <div class="reveal">
        <span class="eyebrow">Next on the calendar</span>
        <h2 class="h2">${esc(ev.title)} ${ev.subtitle ? esc(ev.subtitle) : ""}</h2>
        <ul class="meta">
          <li>${ICON.cal}${esc(fmtDate(ev))}</li>
          <li>${ICON.pin}${esc(ev.place)}</li>
          ${ev.whatsapp ? `<li>${ICON.phone}<a href="${waLink(ev.whatsapp)}" target="_blank" rel="noopener">WhatsApp ${esc(ev.whatsapp)}</a></li>` : ""}
        </ul>
        <div class="countdown" data-countdown="${esc(ev.date)}" aria-live="polite">
          <div><strong data-u="d">00</strong><span>Days</span></div>
          <div><strong data-u="h">00</strong><span>Hours</span></div>
          <div><strong data-u="m">00</strong><span>Minutes</span></div>
          <div><strong data-u="s">00</strong><span>Seconds</span></div>
        </div>
        <p class="lead" style="margin:0 0 30px">${esc(ev.summary)}</p>
        <div class="form-actions">
          ${ev.tickets ? `<a class="btn btn--mint" href="${esc(ev.tickets)}">${esc(ev.ticketLabel || "Buy ticket")} ${ICON.arrow}</a>` : ""}
          <a class="btn ${ev.tickets ? "btn--line" : "btn--mint"}" href="events.html">All events ${ev.tickets ? "" : ICON.arrow}</a>
        </div>
      </div>
    </div>`;
}

// Two or more events in the same week share the spotlight: equal cards, side by side.
function featuredGroupHTML(list) {
  const card = (ev) => `
      <article class="featured-pair__card reveal">
        <a class="featured-pair__poster" href="${esc(ev.tickets || "events.html")}"${ev.posterBg ? ` style="background:${esc(ev.posterBg)}"` : ""}>
          <img src="${esc(ev.image)}" alt="${esc(ev.title)} ${esc(ev.subtitle || "")} poster">
        </a>
        <div class="featured-pair__body">
          <h3 class="h3">${esc(ev.title)} ${ev.subtitle ? `<span class="muted">${esc(ev.subtitle)}</span>` : ""}</h3>
          <ul class="meta">
            <li>${ICON.cal}${esc(fmtDate(ev))}</li>
            <li>${ICON.pin}${esc(ev.place)}</li>
          </ul>
          <div class="countdown countdown--small" data-countdown="${esc(ev.date)}" aria-live="polite">
            <div><strong data-u="d">00</strong><span>Days</span></div>
            <div><strong data-u="h">00</strong><span>Hours</span></div>
            <div><strong data-u="m">00</strong><span>Min</span></div>
            <div><strong data-u="s">00</strong><span>Sec</span></div>
          </div>
          <p class="featured-pair__summary">${esc(ev.summary)}</p>
          ${ev.tickets ? `<a class="btn btn--mint" href="${esc(ev.tickets)}">${esc(ev.ticketLabel || "Buy ticket")} ${ICON.arrow}</a>` : ""}
        </div>
      </article>`;
  return `
    <div class="featured-pair">
      <div class="featured-pair__head reveal">
        <span class="eyebrow">Next on the calendar</span>
        <h2 class="h2">${list.length} events, one week</h2>
      </div>
      <div class="featured-pair__grid">${list.map(card).join("")}</div>
      <p class="featured-pair__all reveal"><a class="btn btn--line" href="events.html">All events</a></p>
    </div>`;
}

function renderEvents() {
  const { upcoming, past, postponed } = splitEvents();

  const featured = $("[data-featured-event]");
  if (featured) {
    const week = upcoming.filter((e) => upcoming.length && startOf(e.date) - startOf(upcoming[0].date) < 7 * 864e5).slice(0, 3);
    featured.innerHTML = week.length > 1
      ? featuredGroupHTML(week)
      : upcoming.length
      ? featuredHTML(upcoming[0])
      : `<div class="reveal"><span class="eyebrow">Events</span><h2 class="h2" style="margin-top:14px">New rides coming soon</h2><p class="lead">Follow us on social media to be the first to know.</p></div>`;
  }

  const up = $("[data-events-upcoming]");
  if (up) {
    const listed = [...upcoming, ...postponed];
    up.innerHTML = listed.length
      ? listed.map((e) => cardHTML(e, false)).join("")
      : `<p class="lead">No upcoming events right now. Check back soon or follow us on Facebook and Instagram.</p>`;
  }
  const pa = $("[data-events-past]");
  if (pa) pa.innerHTML = past.map((e) => cardHTML(e, true)).join("");
  markPosters();
}

// Portrait posters are shown whole (no cropping); landscape photos keep filling the card.
function markPosters() {
  document.querySelectorAll(".card__media img").forEach((img) => {
    const check = () => { if (img.naturalHeight > img.naturalWidth * 1.05) img.closest(".card__media").classList.add("is-poster"); };
    if (img.complete && img.naturalWidth) check(); else img.addEventListener("load", check, { once: true });
  });
}

function startCountdowns() {
  $$("[data-countdown]").forEach((el) => {
    const target = startOf(el.dataset.countdown);
    const tick = () => {
      let diff = Math.max(0, target - new Date());
      const d = Math.floor(diff / 864e5); diff -= d * 864e5;
      const h = Math.floor(diff / 36e5); diff -= h * 36e5;
      const m = Math.floor(diff / 6e4); diff -= m * 6e4;
      const s = Math.floor(diff / 1e3);
      const pad = (n) => String(n).padStart(2, "0");
      $('[data-u="d"]', el).textContent = pad(d);
      $('[data-u="h"]', el).textContent = pad(h);
      $('[data-u="m"]', el).textContent = pad(m);
      $('[data-u="s"]', el).textContent = pad(s);
    };
    tick();
    setInterval(tick, 1000);
  });
}

/* ---------- header / nav ---------- */
function initHeader() {
  const header = $(".site-header");
  const toggle = $(".menu-toggle");
  const overHero = document.body.dataset.header === "over";

  const onScroll = () => {
    if (!overHero) return;
    header.classList.toggle("is-over", window.scrollY < 40);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  toggle?.addEventListener("click", () => {
    const open = document.documentElement.classList.toggle("menu-open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  $$(".nav a").forEach((a) =>
    a.addEventListener("click", () => {
      document.documentElement.classList.remove("menu-open");
      toggle?.setAttribute("aria-expanded", "false");
    })
  );
}

/* ---------- reveal on scroll ---------- */
function initReveal() {
  const items = $$(".reveal");
  if (!("IntersectionObserver" in window)) return items.forEach((i) => i.classList.add("is-in"));
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
    }),
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );
  items.forEach((i) => io.observe(i));
}

/* ---------- shared links ---------- */
function fillLinks() {
  $$("[data-join]").forEach((a) => { a.href = VCM.membershipForm; });
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  const email = VCM.emailParts.join("@");
  $$("[data-email]").forEach((a) => {
    a.href = `mailto:${email}${a.dataset.subject ? `?subject=${encodeURIComponent(a.dataset.subject)}` : ""}`;
    if (a.textContent.includes("[at]")) a.textContent = email;
  });
}

document.documentElement.classList.remove("no-js");
renderEvents();
startCountdowns();
initHeader();
fillLinks();
initReveal();
