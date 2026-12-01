#!/usr/bin/env python3
"""Build the workshop directory (bengkel.html) from assets/data/bengkel.json.

The workshop cards are written into bengkel.html as plain HTML (good for
Google search and for phones without JavaScript); assets/js/bengkel.js only
filters them.

    python3 scripts/build_bengkel.py                # JSON -> bengkel.html
    python3 scripts/build_bengkel.py --csv FILE.csv # CSV (Google Sheet) -> JSON -> bengkel.html

CSV columns (first row = headers, as in docs/bengkel-template.csv):
    nama, negeri, kawasan, alamat, waktu, telefon, whatsapp, moden, klasik,
    servis, maps, sosial
"""
import csv, html, json, re, sys, urllib.parse
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "assets/data/bengkel.json"
PAGE = ROOT / "bengkel.html"

# All 13 states and 3 federal territories.
STATES = [
    ("johor", "Johor"), ("kedah", "Kedah"), ("kelantan", "Kelantan"), ("melaka", "Melaka"),
    ("negeri-sembilan", "Negeri Sembilan"), ("pahang", "Pahang"), ("perak", "Perak"), ("perlis", "Perlis"),
    ("pulau-pinang", "Pulau Pinang"), ("sabah", "Sabah"), ("sarawak", "Sarawak"), ("selangor", "Selangor"),
    ("terengganu", "Terengganu"), ("kuala-lumpur", "W.P. Kuala Lumpur"), ("labuan", "W.P. Labuan"),
    ("putrajaya", "W.P. Putrajaya"),
]
ALIASES = {"penang": "pulau-pinang", "kl": "kuala-lumpur", "wp-kuala-lumpur": "kuala-lumpur", "w-p-kuala-lumpur": "kuala-lumpur",
           "wilayah-persekutuan-kuala-lumpur": "kuala-lumpur", "wp-labuan": "labuan", "w-p-labuan": "labuan",
           "wp-putrajaya": "putrajaya", "w-p-putrajaya": "putrajaya", "malacca": "melaka", "n-sembilan": "negeri-sembilan",
           "ns": "negeri-sembilan"}
NAMES = dict(STATES)
e = lambda s: html.escape(str(s or ""), quote=True)


def slug(s):
    s = re.sub(r"[^a-z0-9]+", "-", str(s or "").lower()).strip("-")
    return ALIASES.get(s, s)


def yes(v):
    return str(v or "").strip().lower() in ("ya", "yes", "y", "1", "true", "/", "✓", "x")


def from_csv(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig")))
    out = []
    for r in rows:
        r = {k.strip().lower(): (v or "").strip() for k, v in r.items() if k}
        if not r.get("nama"):
            continue
        types = [t for t, col in (("moden", "moden"), ("klasik", "klasik")) if yes(r.get(col))]
        out.append({
            "name": r["nama"], "state": r.get("negeri", ""), "area": r.get("kawasan", ""), "address": r.get("alamat", ""),
            "hours": r.get("waktu", ""), "phone": r.get("telefon", ""),
            "whatsapp": yes(r.get("whatsapp")) if r.get("whatsapp") else True,
            "types": types, "services": r.get("servis", ""), "maps": r.get("maps", ""), "social": r.get("sosial", ""),
        })
    return out


def phone_digits(p):
    d = re.sub(r"\D", "", p or "")
    if d.startswith("0"):
        d = "6" + d
    return d


def phones_of(w):
    """'Amir: 012-345 6789; Haikal: 016-920 8820' (or a plain number) -> [(label, number)].
    The first number is the main one (Call / WhatsApp buttons)."""
    out = []
    for part in re.split(r"[;\n]", str(w.get("phone", ""))):
        part = part.strip()
        if not part:
            continue
        label, _, num = part.rpartition(":") if ":" in part else ("", "", part)
        if len(re.sub(r"\D", "", num)) >= 8:
            out.append((label.strip(), num.strip()))
    return out


def card(w):
    name = w["name"].strip()
    state = NAMES[w["_state"]]
    area = w.get("area", "").strip()
    addr = w.get("address", "").strip()
    hours = w.get("hours", "")
    hours = hours if isinstance(hours, list) else [h.strip() for h in re.split(r"\n|;", str(hours)) if h.strip()]
    phones = phones_of(w)
    phone = phones[0][1] if phones else ""
    types = [t for t in ("moden", "klasik") if t in [x.lower() for x in w.get("types", [])]]
    tags = "".join(f'<span class="wk-tag wk-tag--{t}">{"Modern · Moden" if t == "moden" else "Classic · Klasik"}</span>' for t in types)
    rows = []
    if addr:
        rows.append(f'<div><dt>Address · Alamat</dt><dd>{e(addr)}</dd></div>')
    if hours:
        rows.append(f'<div><dt>Hours · Waktu operasi</dt><dd>{"<br>".join(e(h) for h in hours)}</dd></div>')
    if phones:
        lines = "<br>".join(f'{e(lb) + " · " if lb else ""}<a href="tel:+{phone_digits(n)}">{e(n)}</a>' for lb, n in phones)
        rows.append(f'<div><dt>Phone · Telefon</dt><dd>{lines}</dd></div>')
    if w.get("services"):
        rows.append(f'<div><dt>Services · Servis</dt><dd>{e(w["services"])}</dd></div>')
    q = urllib.parse.quote(f"{name}, {addr}" if addr else f"{name}, {area}, {state}")
    maps = w.get("maps") or f"https://www.google.com/maps/search/?api=1&query={q}"
    acts = []
    if phone:
        who = f" {e(phones[0][0])}" if phones[0][0] and len(phones) > 1 else ""
        acts.append(f'<a class="btn btn--small" href="tel:+{phone_digits(phone)}">Call{who}</a>')
        if w.get("whatsapp", True):
            acts.append(f'<a class="btn btn--small btn--line" href="https://wa.me/{phone_digits(phone)}" target="_blank" rel="noopener">WhatsApp</a>')
    acts.append(f'<a class="btn btn--small btn--line" href="{e(maps)}" target="_blank" rel="noopener">Google Maps</a>')
    acts.append(f'<a class="btn btn--small btn--line" href="https://waze.com/ul?q={urllib.parse.quote(addr or name + ", " + state)}&amp;navigate=yes" target="_blank" rel="noopener">Waze</a>')
    if w.get("social"):
        net = "Facebook" if "facebook." in w["social"] else "Instagram" if "instagram." in w["social"] else "Facebook / IG"
        acts.append(f'<a class="btn btn--small btn--line" href="{e(w["social"])}" target="_blank" rel="noopener">{net}</a>')
    search = " ".join([name, area, addr, state, w.get("services", ""), " ".join(types)]).lower()
    return f'''        <article class="wk-card" data-search="{e(search)}">
          <div class="wk-card__head"><h3>{e(name)}</h3><div class="wk-tags">{tags}</div></div>
          <p class="wk-area">{e(area + ", " if area else "")}{e(state)}</p>
          <dl class="wk-info">{"".join(rows)}</dl>
          <div class="wk-actions">{"".join(acts)}</div>
        </article>'''


def build(workshops):
    for w in workshops:
        w["_state"] = slug(w.get("state"))
        if w["_state"] not in NAMES:
            sys.exit(f'Unknown state "{w.get("state")}" for workshop "{w.get("name")}". Use one of: {", ".join(n for _, n in STATES)}')
    by = {s: sorted([w for w in workshops if w["_state"] == s], key=lambda w: (w.get("area", "").lower(), w["name"].lower())) for s, _ in STATES}
    chips = [f'<button type="button" class="wk-chip" data-state="all" aria-pressed="true">All states · Semua <span>{len(workshops)}</span></button>']
    chips += [f'<button type="button" class="wk-chip{" is-empty" if not by[s] else ""}" data-state="{s}" aria-pressed="false">{e(n)} <span>{len(by[s])}</span></button>' for s, n in STATES]
    groups = []
    for s, n in STATES:
        if by[s]:
            groups.append(f'''      <section class="wk-state" id="{s}" data-state="{s}">
        <h2 class="wk-state__title">{e(n)} <span>{len(by[s])} {"workshop" if len(by[s]) == 1 else "workshops"}</span></h2>
        <div class="wk-grid">
{chr(10).join(card(w) for w in by[s])}
        </div>
      </section>''')
        else:
            groups.append(f'''      <section class="wk-state wk-state--empty" id="{s}" data-state="{s}" hidden>
        <h2 class="wk-state__title">{e(n)}</h2>
        <p class="muted">No workshops listed in {e(n)} yet. Know a good one? <a href="#cadang">Suggest a workshop</a>. · Belum ada bengkel disenaraikan di {e(n)}.</p>
      </section>''')
    empty_states = [n for s, n in STATES if not by[s]]
    none_note = (f'<p class="muted wk-none" data-none>No listings yet · Belum ada senarai: {e(", ".join(empty_states))}.</p>'
                 if workshops and empty_states else "")
    intro = "" if workshops else '<div class="notice notice--info" data-compiling>The list is being compiled. Check back soon, or suggest a workshop below. · Senarai sedang disusun.</div>'
    # Structured data so Google can show the workshops in search.
    ld = [{"@type": "AutoRepair", "name": w["name"], "telephone": (phones_of(w) or [("", None)])[0][1],
           "address": {"@type": "PostalAddress", "streetAddress": w.get("address") or None, "addressLocality": w.get("area") or None,
                       "addressRegion": NAMES[w["_state"]], "addressCountry": "MY"}} for w in workshops]
    ld_json = json.dumps({"@context": "https://schema.org", "@graph": ld}, ensure_ascii=False).replace("</", "<\\/")
    block = f'''<!-- BENGKEL:START (generated by scripts/build_bengkel.py from assets/data/bengkel.json; do not edit by hand) -->
    <div class="wk-controls">
      <div class="field wk-search"><label for="wk-q">Search · Cari</label><input id="wk-q" type="search" autocomplete="off" placeholder="Name, town or service · Nama, bandar"></div>
      <div class="wk-chips" role="group" aria-label="State · Negeri">
        {chr(10).join("        " + c if i else c for i, c in enumerate(chips))}
      </div>
    </div>
    {intro}
    <p class="muted wk-count" data-count aria-live="polite"></p>
    <div class="wk-list">
{chr(10).join(groups)}
    </div>
    <p class="muted wk-nomatch" data-nomatch hidden>No workshops match your search. · Tiada bengkel sepadan.</p>
    {none_note}
    <script type="application/ld+json">{ld_json}</script>
    <!-- BENGKEL:END -->'''
    page = PAGE.read_text(encoding="utf-8")
    page = re.sub(r"<!-- BENGKEL:START.*?<!-- BENGKEL:END -->", lambda m: block, page, flags=re.S)
    PAGE.write_text(page, encoding="utf-8")
    print(f"{len(workshops)} workshops in {sum(1 for s in by if by[s])} states -> {PAGE.name}")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--csv":
        ws = from_csv(sys.argv[2])
        DATA.write_text(json.dumps({"updated": date.today().isoformat(), "workshops": ws}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    data = json.loads(DATA.read_text(encoding="utf-8"))
    build(data.get("workshops", []))
