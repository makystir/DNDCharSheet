#!/usr/bin/env python3
"""
One-off extraction of "D&D Shop Catalog, V-1.8.pdf" into JSON (and optionally
a TypeScript data module). Kept in the repo so the extraction is reproducible
and reviewable. src/data/shop-catalog.ts is the source of truth after the
one-time hand review; this script is not part of the build.

Source: D&D Shop Catalog V-1.8 (9 landscape pages, 792x612, two columns).
Created by Reddit user /u/jrobharing, edited and added to by /u/Inalisk,
additional content by /u/Shinotama. Third-party fan content.

Why word coordinates: plain text loses which of the four mark columns
(Limited Stock, Rural, Urban, Premium) an "X" belongs to, because blank cells
vanish. This script uses PyMuPDF page.get_text("words") (and "dict" for the
title font sizes) and assigns each X/O to the nearest header column centre.

How the page is read (rules, all explicit here):
  * Each page is split into a left (x < 396) and a right column; columns are
    read top to bottom, left then right, pages in order.
  * Shop titles are 14 pt Cambria-Bold spans; theme titles and availability
    table titles are 12 pt Cambria-Italic spans. A shop title opens a new
    shop and the rows start at the next "Item Name" header row. A column that
    begins with a bare header row continues the previous shop. A theme title
    switches shop without a header row (it reuses the column geometry).
  * "Hard Sell", "Selling Cap" and "Trade goods accepted" lines are attached
    to the nearest shop title in the same column and removed from the rows.
  * Row geometry comes from each table's header row: x of "Item", x of the
    three "Cost"/"Value" columns, and the centres of Limited/Rural/Urban/
    Premium. Name words are left of (first cost x - 14). Cost words are split
    into the three cells at (second cost x - 12) and (third cost x - 12).
  * Section path: a "[Bracket]" line is level 0. A non-bracket line without
    cost or marks, starting within [base-6, base+12) of the "Item" x, is a
    level 1 sub-header; it stays active until a row at x <= its x or the next
    bracket. A line of 10 or more words is prose and ends the table.
  * Cells are verbatim (mojibake from the PDF text layer such as "â€“" is
    repaired to the real character). cp is set only for cells that are
    exactly "N gp", "N sp" or "N cp" (1 gp = 100 cp, 1 sp = 10 cp,
    PHB 2024 Coins table).
  * Availability tables, creature parts values and the tattoo list are read
    from fixed windows (page, column, y range) written below for V-1.8.

Usage:
  python scripts/extract-shop-catalog.py [--pdf PATH] [--out DIR] [--ts FILE]
Defaults write .agents/tasks/shop-price-lookup/extracted.json, render page
PNGs (dpi 130) into .agents/tasks/shop-price-lookup/pages/, print per-shop
row counts and the log of cells that could not be classified.
"""
import argparse
import collections
import json
import pathlib
import re
import sys

import pymupdf

DEFAULT_PDF = r"Docs\D&D Shop Catalog, V-1.8.pdf"  # copy of the original download; Docs/ is gitignored
DEFAULT_OUT = pathlib.Path(".agents/tasks/shop-price-lookup")
COL_SPLIT = 396
FOOTER_Y = 580

SHOP_TITLES = {
    "Blacksmith/Armory": "blacksmith-armory",
    "Fletcher/Bowyer": "fletcher-bowyer",
    "Leatherworker": "leatherworker",
    "Temple/Faith Supplies": "temple-faith-supplies",
    "Book Prices (Library or Otherwise)": "book-prices",
    "General Store": "general-store",
    "Adventuring Supplies": "adventuring-supplies",
    "Tailor/Textiles": "tailor-textiles",
    "Transportation": "transportation",
    "Jeweler/Stonecutter": "jeweler-stonecutter",
    "Potion Shop": "potion-shop",
    "Arcane Shop": "arcane-shop",
    "Common Meal & Inn Prices": "meals-and-inn-prices",
    "Market Produce/ Foods": "market-produce",
    "High End Clothing": "high-end-clothing",
    "Special Materials, Leather Armor Pieces": "custom-armor-parts",
    "Special Crafting Materials": "special-crafting-materials",
    "Tattoo Shop": "tattoo-shop",
}
THEME_TITLES = {
    "Water-side Theme": "water-side-theme",
    "Magical Theme": "magical-theme",
    "Shady Dealer Theme": "shady-dealer-theme",
    "Art and Games Theme": "art-and-games-theme",
}
REF_TITLES = {  # titles whose content is read from fixed windows, not as rows
    "Spellcaster Availability",
    "Gemstone Availability",
    "Potion Availability",
    "Spell Scroll/ Gem Availability",
    "Tattoo Availability",
    "Creature Parts Values",
}

# Free-text notes: shop id -> list of (page, col, y0, y1, xmin) windows (verbatim text)
NOTE_WINDOWS = {
    "temple-faith-supplies": [(2, 0, 468, 482, 200)],
    "book-prices": [(2, 1, 28, 52, 650)],
    "transportation": [(4, 1, 218, 233, 580)],
    "high-end-clothing": [(8, 0, 126, 168, 180)],
    "custom-armor-parts": [(8, 1, 18, 52, 690)],
    "special-crafting-materials": [
        (8, 1, 245, 270, 600),
        (8, 1, 522, 575, 405),
    ],
    "jeweler-stonecutter": [(5, 1, 322, 450, 405)],
    "meals-and-inn-prices": [(7, 0, 20, 52, 230), (7, 0, 538, 575, 30)],
    "market-produce": [(7, 1, 19, 52, 580)],
    "tattoo-shop": [(9, 0, 20, 52, 230), (9, 1, 38, 53, 640)],
}

COST_PATTERNS = [
    re.compile(r"^\+?\d[\d,]*(\.\d+)?\s?(gp|sp|cp)$", re.I),
    re.compile(r"^\d[\d,]*(\.\d+)?$"),
    re.compile(r"^\d+(\.\d+)?%$"),
    re.compile(r"^X\d+$"),
    re.compile(r"^\(x[\d.]+\)$"),
    re.compile(r"^See Spell$"),
    re.compile(r"^\(n/a\)$"),
    re.compile(r"^\(na/\)$"),
    re.compile(r"^\+?CR% [NLH]\.$"),
]
CP_RE = re.compile(r"^(\d[\d,]*(?:\.\d+)?)\s?(gp|sp|cp)$", re.I)
UNIT_CP = {"gp": 100, "sp": 10, "cp": 1}
HEADER_FILLER = {"Locale", "Stock", "(Normal)", "(Cheap)", "(Expensive)", "(Low)", "(High)"}


def fix(s):
    """Repair UTF-8 text that the PDF text layer decoded as cp1252."""
    try:
        return s.encode("cp1252").decode("utf-8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return s


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def cp_of(text):
    m = CP_RE.match(text)
    if not m:
        return None
    v = float(m.group(1).replace(",", "")) * UNIT_CP[m.group(2).lower()]
    return int(v) if v == int(v) else None


def cell(text):
    if not text:
        return None
    c = {"text": text}
    cp = cp_of(text)
    if cp is not None:
        c["cp"] = cp
    return c


class W:
    __slots__ = ("x0", "x1", "cx", "cy", "t")

    def __init__(self, w):
        self.x0, self.x1 = w[0], w[2]
        self.cx = (w[0] + w[2]) / 2
        self.cy = (w[1] + w[3]) / 2
        self.t = fix(w[4])


def lines_of(words, tol=2.0):
    """Cluster words into visual lines by y; each line is sorted by x."""
    out = []
    for w in sorted(words, key=lambda w: (w.cy, w.x0)):
        if out and w.cy - out[-1][0] <= tol:
            out[-1][1].append(w)
        else:
            out.append([w.cy, [w]])
    return [(y, sorted(ws, key=lambda w: w.x0)) for y, ws in out]


def text_of(ws):
    return " ".join(w.t for w in ws)


def col_of(x):
    return 0 if x < COL_SPLIT else 1


def load_page(page):
    words = [W(w) for w in page.get_text("words") if (w[1] + w[3]) / 2 < FOOTER_Y]
    titles = []  # (col, cy, bbox, text, size)
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                t = fix(s["text"]).strip()
                if s["size"] >= 12 and t:
                    bb = s["bbox"]
                    titles.append({
                        "col": col_of(bb[0]), "cy": (bb[1] + bb[3]) / 2, "bbox": bb,
                        "text": re.sub(r"\s+", " ", t), "size": s["size"],
                    })
    return words, titles


def remove_in_bbox(words, bb, pad=1.5):
    return [w for w in words if not (bb[0] - pad <= w.cx <= bb[2] + pad and bb[1] - pad <= w.cy <= bb[3] + pad)]


def pull_line_after(words, first_texts):
    """Find a line starting with the given word sequence; return (line_words, rest)."""
    n = len(first_texts)
    ordered = sorted(words, key=lambda w: (w.cy, w.x0))
    for i in range(len(ordered) - n + 1):
        seq = ordered[i:i + n]
        if [w.t for w in seq] == first_texts:
            y = seq[0].cy
            line = [w for w in words if abs(w.cy - y) <= 1.3 and w.x0 >= seq[0].x0 - 1]
            return sorted(line, key=lambda w: w.x0), [w for w in words if w not in line]
    return None, words


def window_text(words, y0, y1, xmin, xmax=10000):
    ws = [w for w in words if y0 <= w.cy <= y1 and xmin <= w.x0 <= xmax]
    return " ".join(text_of(l) for _, l in lines_of(ws, 2.5))


def parse_cap(text, label):
    m = re.match(rf"^{label} \(daily\) at (.+?) \(Cheap: (.+?), Expensive: (.+?)\)$", text)
    if not m:
        return None
    return {"normal": m.group(1), "cheap": m.group(2), "expensive": m.group(3)}


def run(pdf_path, out_dir, ts_path):
    doc = pymupdf.open(pdf_path)
    pages_dir = out_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    for i, p in enumerate(doc):
        p.get_pixmap(dpi=130).save(str(pages_dir / f"page-{i + 1}.png"))

    shops = collections.OrderedDict()
    items = []
    log = []
    reference = []
    cur_shop = None
    mode = "idle"
    geom = {}
    sec_bracket = None
    sec_sub = None
    sub_x = None
    page_data = []

    # Pass 1: per page/column word sets, titles, hard sell / cap / trade lines
    for pi, page in enumerate(doc):
        pno = pi + 1
        words, titles = load_page(page)
        page_data.append((pno, [w for w in words], titles))
        shop_titles = [t for t in titles if t["text"] in SHOP_TITLES]
        for t in shop_titles:
            sid = SHOP_TITLES[t["text"]]
            shops.setdefault(sid, {"id": sid, "name": t["text"], "page": pno})
        for col in (0, 1):
            cw = [w for w in words if col_of(w.cx) == col]
            for label, key, seq in (("Hard Sell", "hardSell", ["Hard", "Sell"]),
                                    ("Selling Cap", "sellingCap", ["Selling", "Cap"]),
                                    ("Trade goods", "tradeGoods", ["Trade", "goods"])):
                while True:
                    line, rest = pull_line_after(cw, seq)
                    if line is None:
                        break
                    cw = rest
                    cands = [t for t in shop_titles if t["col"] == col]
                    if not cands:
                        log.append(f"p{pno} c{col}: {label} line without a shop title: {text_of(line)}")
                        continue
                    t = min(cands, key=lambda t: abs(t["cy"] - line[0].cy))
                    sid = SHOP_TITLES[t["text"]]
                    txt = text_of(line)
                    if key == "tradeGoods":
                        shops[sid]["tradeGoods"] = txt
                    else:
                        parsed = parse_cap(txt, label)
                        if parsed is None:
                            log.append(f"p{pno} c{col}: cannot parse {label}: {txt}")
                        else:
                            shops[sid][key] = parsed

    # Pass 2: rows
    unclassified = []
    for pno, words, titles in page_data:
        # strip title words and the hard sell / cap / trade lines
        for t in titles:
            words = remove_in_bbox(words, t["bbox"])
        for col in (0, 1):
            cw = [w for w in words if col_of(w.cx) == col]
            for seq in (["Hard", "Sell"], ["Selling", "Cap"], ["Trade", "goods"]):
                while True:
                    line, cw2 = pull_line_after(cw, seq)
                    if line is None:
                        break
                    cw = cw2
            events = [("title", t["cy"], t) for t in titles if t["col"] == col]
            events += [("line", y, ws) for y, ws in lines_of(cw)]
            events.sort(key=lambda e: e[1])
            for kind, y, payload in events:
                if kind == "title":
                    tt = payload["text"]
                    if tt in SHOP_TITLES:
                        cur_shop, mode = SHOP_TITLES[tt], "idle"
                        sec_bracket = sec_sub = sub_x = None
                    elif tt in THEME_TITLES:
                        sid = THEME_TITLES[tt]
                        shops.setdefault(sid, {"id": sid, "name": tt, "page": pno})
                        cur_shop, mode = sid, "rows"
                        sec_bracket = sec_sub = sub_x = None
                    elif tt in REF_TITLES:
                        cur_shop, mode = None, "idle"
                    else:
                        log.append(f"p{pno} c{col}: unknown title {tt!r}")
                    continue
                ws = payload
                txt = text_of(ws)
                first = ws[0]
                if txt.startswith("Continued "):
                    continue
                if len(ws) >= 2 and ws[0].t == "Item" and ws[1].t in ("Name", "Descriptions") and ws[1].t == "Name":
                    if cur_shop is None:
                        continue
                    heads = [w for w in ws if w.t in ("Cost", "Value")]
                    marks = {w.t: w.cx for w in ws if w.t in ("Limited", "Rural", "Urban", "Premium")}
                    geom = {"name_x": ws[0].x0, "cost_x": [h.x0 for h in heads[:3]], "marks": marks}
                    mode = "rows"
                    continue
                if mode != "rows" or cur_shop is None:
                    continue
                if all(w.t in HEADER_FILLER for w in ws) or txt.startswith("(Can apply"):
                    if txt.startswith("(Can apply"):
                        shops[cur_shop]["themeNote"] = txt
                    continue
                if not geom or len(geom["cost_x"]) < 3:
                    continue
                name_x = geom["name_x"]
                c1, c2, c3 = geom["cost_x"]
                mark_words = [w for w in ws if w.t in ("X", "O") and w.x0 >= c3 - 5]
                rest = [w for w in ws if w not in mark_words]
                name_words = [w for w in rest if w.x0 < c1 - 14]
                cost_words = [w for w in rest if w.x0 >= c1 - 14]
                name = text_of(name_words)
                if not name_words and not mark_words:
                    continue  # right-hand notes or stray text with no item name
                if txt.startswith("[") and not cost_words:
                    inner = text_of([w for w in ws if w not in mark_words]).replace("[", "", 1)
                    inner = re.sub(r"\]", "", inner, count=1)
                    sec_bracket, sec_sub, sub_x = inner.strip(), None, None
                    if mark_words:
                        unclassified.append({"page": pno, "kind": "stray-mark", "shop": cur_shop,
                                             "text": txt, "note": "locale mark on a section header line"})
                    continue
                if not cost_words and not mark_words:
                    if len(ws) >= 10:
                        mode = "idle"
                        continue
                    if name_x - 6 <= first.x0 < name_x + 12:
                        sec_sub, sub_x = name, first.x0
                    else:
                        unclassified.append({"page": pno, "kind": "unclassified-line", "shop": cur_shop, "text": txt})
                    continue
                # item row
                cells = {0: [], 1: [], 2: []}
                for w in cost_words:
                    k = 0 if w.x0 < c2 - 12 else (1 if w.x0 < c3 - 12 else 2)
                    cells[k].append(w)
                cell_text = [text_of(cells[k]) for k in range(3)]
                bad = [c for c in cell_text if c and not any(p.match(c) for p in COST_PATTERNS)]
                if bad and len(ws) >= 10 and not mark_words:
                    mode = "idle"  # prose paragraph after the table
                    continue
                if bad or not name:
                    mode_note = "unparsed cell"
                    unclassified.append({"page": pno, "kind": "unclassified-cell", "shop": cur_shop,
                                         "text": txt, "note": mode_note})
                    continue
                if sub_x is not None and first.x0 <= sub_x + 0.5:
                    sec_sub, sub_x = None, None
                section = [s for s in (sec_bracket, sec_sub) if s]
                flags = {"Limited": False, "Rural": None, "Urban": None, "Premium": None}
                for mw in mark_words:
                    if not geom["marks"]:
                        break
                    nearest = min(geom["marks"].items(), key=lambda kv: abs(kv[1] - mw.cx))
                    if abs(nearest[1] - mw.cx) > 20:
                        unclassified.append({"page": pno, "kind": "mark-offset", "shop": cur_shop, "text": txt})
                        continue
                    key = nearest[0]
                    if key == "Limited":
                        flags["Limited"] = True
                        if mw.t == "O":
                            unclassified.append({"page": pno, "kind": "limited-O", "shop": cur_shop, "text": txt})
                    else:
                        flags[key] = "clergy" if mw.t == "O" else "yes"
                items.append({
                    "shop": cur_shop, "section": section, "name": name,
                    "normal": cell(cell_text[0]), "cheap": cell(cell_text[1]), "expensive": cell(cell_text[2]),
                    "limitedStock": flags["Limited"], "rural": flags["Rural"], "urban": flags["Urban"],
                    "premium": flags["Premium"], "page": pno, "col": col, "y": round(y),
                })

    # unique ids
    seen = collections.Counter()
    for it in items:
        base = slug("-".join([it["shop"], *it["section"], it["name"]]))
        seen[base] += 1
        it["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"
        if seen[base] > 1:
            it["dup"] = True

    # notes
    page_words = {pno: ws for pno, ws, _ in page_data}
    for sid, wins in NOTE_WINDOWS.items():
        parts = []
        for (pno, col, y0, y1, xmin) in wins:
            ws = [w for w in page_words[pno] if col_of(w.cx) == col]
            parts.append(window_text(ws, y0, y1, xmin))
        shops[sid]["note"] = " ".join(p for p in parts if p)
    for sid, s in shops.items():
        if "themeNote" in s:
            s["note"] = s.pop("themeNote")

    # reference tables
    def region(pno, col, y0, y1):
        return [w for w in page_words[pno] if col_of(w.cx) == col and y0 <= w.cy <= y1]

    def prose_table(pno, col, y0, y1, label_max_x, bands, rid, title, columns, dpct_x=None):
        ws = region(pno, col, y0, y1)
        rows = []
        for _, line in lines_of(ws, 2.5)[1:]:  # skip the header line
            label = [w for w in line if w.x0 < label_max_x]
            if label:
                rows.append({"label": text_of(label), "cols": [[] for _ in bands], "d": ""})
            if not rows:
                continue
            for w in line:
                if w.x0 < label_max_x:
                    continue
                if dpct_x is not None and w.x0 >= dpct_x and re.match(r"^\d+-\d+$", w.t):
                    rows[-1]["d"] = w.t
                    continue
                for bi, (bx0, bx1) in enumerate(bands):
                    if bx0 <= w.x0 < bx1:
                        rows[-1]["cols"][bi].append(w.t)
                        break
        out_rows = []
        for r in rows:
            row = [r["label"], *[re.sub(r"(\d-) (\d)", r"\1\2", " ".join(c)) for c in r["cols"]]]
            if dpct_x is not None:
                row.append(r["d"])
            out_rows.append(row)
        reference.append({"id": rid, "title": title, "columns": columns, "rows": out_rows})

    prose_table(2, 0, 485, 580, 80, [(80, 1000)], "spellcaster-availability", "Spellcaster Availability",
                ["Locale", "Available Spellcasters"])
    prose_table(5, 1, 505, 580, 452, [(452, 735)], "gemstone-availability", "Gemstone Availability",
                ["Selection", "Gemstones Available", "d%"], dpct_x=735)
    prose_table(6, 0, 347, 412, 80, [(80, 345)], "potion-availability", "Potion Availability",
                ["Selection", "Potion Names", "d%"], dpct_x=345)
    prose_table(6, 1, 372, 572, 460, [(460, 598), (598, 735)], "scroll-availability",
                "Spell Scroll/ Gem Availability",
                ["Selection", "Offensive Spells", "Support Spells", "d%"], dpct_x=735)

    # tattoo availability
    ws = region(9, 1, 86, 482)
    hdr = [w for w in region(9, 1, 60, 75)]
    mk = {}
    for w in hdr:
        if w.t in ("Rural", "Urban", "Premium", "Special"):
            mk[w.t] = w.cx
    rows = []
    for _, line in lines_of(ws, 2.5):
        if line[0].t.startswith("["):
            continue
        name = text_of([w for w in line if w.x0 < 518])
        costw = [w for w in line if 518 <= w.x0 < 560]
        size = text_of([w for w in line if 560 <= w.x0 < 590])
        cx = text_of([w for w in line if 590 <= w.x0 < 640])
        marks = {k: "" for k in mk}
        for w in line:
            if w.x0 >= 640 and w.t in ("X", "O"):
                k = min(mk.items(), key=lambda kv: abs(kv[1] - w.cx))[0]
                marks[k] = w.t
        if not costw:
            continue
        rows.append([name, text_of(costw), size, cx, marks["Rural"], marks["Urban"], marks["Premium"], marks["Special"]])
    reference.append({"id": "tattoo-availability", "title": "Tattoo Availability",
                      "columns": ["Item Name", "Cost", "Size", "Complexity", "Rural Locale", "Urban Locale",
                                  "Premium Locale", "Special Locale"], "rows": rows})

    # creature parts
    rows = []
    for _, line in lines_of(region(8, 0, 82, 125), 2.5):
        if line[0].t.startswith("["):
            continue
        name = text_of([w for w in line if w.x0 < 130])
        vals = [w.t for w in line if w.x0 >= 130]
        rows.append([name, *vals])
    reference.append({"id": "creature-parts", "title": "Creature Parts Values",
                      "columns": ["Item Name", "Value (Normal)", "Value (Low)", "Value (High)"],
                      "rows": rows, "note": "[Selling Value (Creature XP %)]"})

    result = {"shops": list(shops.values()), "items": items, "reference": reference,
              "unclassified": unclassified, "log": log}
    (out_dir / "extracted.json").write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8")

    counts = collections.Counter(i["shop"] for i in items)
    print("Per-shop row counts:")
    for s in shops.values():
        print(f"  {s['id']:<28} {counts.get(s['id'], 0):>4}")
    print(f"  {'TOTAL':<28} {sum(counts.values()):>4}")
    print("Reference tables:", {r["id"]: len(r["rows"]) for r in reference})
    print(f"Unclassified / flagged lines: {len(unclassified)}")
    for u in unclassified:
        print("  ", u["kind"], f"p{u['page']}", u["shop"], "|", u["text"][:110])
    for l in log:
        print("LOG:", l)
    return result


# ---------------------------------------------------------------------------
# Source issue scan. Source problems are recorded, never corrected in the data.
# ---------------------------------------------------------------------------

NAMED_ISSUES = [
    # (shop, name, section-last or None, field, printed-override, kind, note)
    ("book-prices", "Uncommon, Hard Bound", None, "cheap", None, "typo",
     "Cheap is printed in silver ('14 sp') while Normal and Expensive are in gold. Every other row of this table "
     "uses gp, and the 75% pattern would give about 15 gp."),
    ("tattoo-shop", "Large", "Glamor Ink (Choice Varies)", "cheap", None, "typo",
     "Cheap '2800 gp' is higher than Normal (400 gp) and Expensive (600 gp). Probably 280 gp, as for Glow Ink Large."),
    ("custom-armor-parts", "Boots", None, "row", "1 gp 3 gp 6 gp", "order",
     "Normal 1 gp, Cheap 3 gp, Expensive 6 gp: Cheap is above Normal. The Boots row of the Tailor's custom clothing "
     "prints 4 gp, 3 gp, 6 gp, so Normal may be 4 gp."),
    ("tattoo-shop", "Small", "Beastial Ink", "cheap", None, "order",
     "Cheap '163 gp' is higher than Normal (125 gp). The 75% pattern would give about 94 gp. The Medium and Large "
     "rows of the same ink are 250/175/375 and 500/375/750."),
    ("jeweler-stonecutter", "Stonecutting (+ value)", None, "expensive", None, "typo",
     "Printed '(na/)'; the Cheap cell prints '(n/a)'. Normal prints '0.25' with no unit."),
]

TEXT_ISSUES = [
    # (shop, item label, field, printed, note)
    ("jeweler-stonecutter", "(section heading)", "section", "[Genstones by Value]",
     "Misspelling of Gemstones. Not corrected."),
    ("market-produce", "(section heading)", "section", "[Vendor/ Stand Items}",
     "Heading opened with '[' and closed with '}'. Not corrected."),
    ("art-and-games-theme", "Shawn", "name", "Shawn",
     "PHB instrument is the shawm. Not corrected."),
    ("tattoo-shop", "Beastial Ink", "name", "Beastial Ink", "Probably 'Bestial Ink'. Not corrected."),
    ("jeweler-stonecutter", "Fire opal / Yellow Sapphire / Jacinth", "name", "(Firey red), (Firey yellow), (Firey orange)",
     "'Firey' for 'Fiery' in three gem descriptions. Not corrected."),
    ("special-crafting-materials", "Orichalum", "name", "Orichalum", "Probably 'Orichalcum'. Not corrected."),
    ("jeweler-stonecutter", "(continuation line)", "name", "Continued from \"Gem / Prospectors Shop\" section...",
     "The page 5 continuation line calls the shop \"Gem / Prospectors Shop\"; its title is Jeweler/Stonecutter. Not corrected."),
    ("arcane-shop", "(Spell Scroll/ Gem Availability table)", "text", "Telekenisis",
     "Misspelling of Telekinesis. Not corrected."),
    ("meals-and-inn-prices", "Omelet “your’ Way", "name", "Omelet “your’ Way",
     "Opening curly double quote closed with an apostrophe. Not corrected."),
    ("jeweler-stonecutter", "(Gemstone Availability table)", "text", "Less than twenty 10gp gemstone",
     "'gemstone' singular in the Fair row. Not corrected."),
]


def parse_gp(text):
    m = re.match(r"^(\d[\d,]*)(?: gp)?$", text or "")
    return int(m.group(1).replace(",", "")) if m else None


def build_issues(shops, items):
    issues = []
    have = set()

    def add(shop, item, field, printed, kind, note, item_id=None):
        key = (item_id or item, field)
        if key in have:
            return
        have.add(key)
        d = {"shop": shop, "item": item, "field": field, "printed": printed, "kind": kind, "note": note}
        if item_id:
            d["itemId"] = item_id
        issues.append(d)

    def row_text(it):
        return " ".join(c["text"] if c else "-" for c in (it["normal"], it["cheap"], it["expensive"]))

    for shop, name, sec, field, printed, kind, note in NAMED_ISSUES:
        hits = [i for i in items if i["shop"] == shop and i["name"] == name
                and (sec is None or (i["section"] and i["section"][-1] == sec))]
        if len(hits) != 1:
            raise SystemExit(f"named issue not found uniquely: {shop} {name} {sec} ({len(hits)})")
        it = hits[0]
        p = printed or (it[field]["text"] if it.get(field) else "")
        add(shop, name if not sec else f"{name} ({sec})", field, p, kind, note, it["id"])

    # per-shop modal ratios (rows with Normal of 10 gp or more), default 0.75 and 1.5
    modal = {}
    for sid in {i["shop"] for i in items}:
        cc, ee = collections.Counter(), collections.Counter()
        for i in items:
            n_, c_, e_ = i["normal"], i["cheap"], i["expensive"]
            if i["shop"] == sid and n_ and c_ and e_ and all("cp" in x for x in (n_, c_, e_)) and n_["cp"] >= 1000:
                cc[round(c_["cp"] / n_["cp"] * 20)] += 1
                ee[round(e_["cp"] / n_["cp"] * 20)] += 1
        def pick(cnt, default):
            if sum(cnt.values()) >= 3:
                val, num = cnt.most_common(1)[0]
                if num / sum(cnt.values()) >= 0.6:
                    return val / 20
            return default

        modal[sid] = (pick(cc, 0.75), pick(ee, 1.5))
    for it in items:
        shop, nm = it["shop"], it["name"]
        label = nm if not it["section"] else f"{nm} ({it['section'][-1]})"
        n, c, e = it["normal"], it["cheap"], it["expensive"]
        # missing costs
        if not (n and c and e):
            add(shop, label, "row", row_text(it), "missing",
                "One or more of Normal, Cheap, Expensive is blank.", it["id"])
        # order and ratio
        if n and c and "cp" in n and "cp" in c and c["cp"] > n["cp"]:
            add(shop, label, "cheap", c["text"], "order", f"Cheap ({c['text']}) is higher than Normal ({n['text']}).", it["id"])
        if n and e and "cp" in n and "cp" in e and n["cp"] > e["cp"]:
            add(shop, label, "expensive", e["text"], "order", f"Normal ({n['text']}) is higher than Expensive ({e['text']}).", it["id"])
        if n and c and e and all("cp" in x for x in (n, c, e)):
            for field, cellv, factor, std in (("cheap", c, modal[shop][0], 0.75), ("expensive", e, modal[shop][1], 1.5)):
                exp = n["cp"] * factor
                unit = UNIT_CP[cellv["text"].split()[-1].lower()] if " " in cellv["text"] else 1
                near_usual = abs(cellv["cp"] - exp) <= max(unit, 0.06 * exp)
                near_std = abs(cellv["cp"] - n["cp"] * std) <= max(unit, 0.06 * n["cp"] * std)
                if not (near_usual or near_std):
                    add(shop, label, field, cellv["text"], "ratio",
                        f"Normal {n['text']} gives about {exp:g} cp at {round(factor * 100)}% (the usual ratio of this shop); printed "
                        f"{cellv['text']} ({cellv['cp']} cp). Report only: the row may be priced this way on purpose.", it["id"])
        # formats
        for field, cellv in (("normal", n), ("cheap", c), ("expensive", e)):
            if not cellv:
                continue
            t = cellv["text"]
            if re.match(r"^\d+(gp|sp|cp)$", t):
                add(shop, label, field, t, "format", "Unit glued to the number ('2sp'); other cells use '2 sp'.", it["id"])
            if re.match(r"^\d[\d,]*\s(GP)$", t):
                add(shop, label, field, t, "format", "Unit printed in capitals ('GP'); other cells use 'gp'.", it["id"])
            if re.match(r"^\d+(\.\d+)?$", t):
                add(shop, label, field, t, "format", "Number with no unit.", it["id"])
        # marks
        if not it["limitedStock"] and not any(it[k] for k in ("rural", "urban", "premium")):
            add(shop, label, "marks", "(none)", "marks",
                "No availability mark (Limited Stock, Rural, Urban or Premium) is printed on this row.", it["id"])
        if it.get("dup"):
            add(shop, label, "name", nm, "duplicate", "Same name in the same section of this shop; id suffixed.", it["id"])

    # Hard Sell / Selling Cap
    no_unit = []
    for s in shops:
        hs, sc = s.get("hardSell"), s.get("sellingCap")
        if hs and not hs["expensive"].endswith("gp"):
            no_unit.append(s["id"])
        if hs and not sc:
            add(s["id"], "(Selling Cap line)", "sellingCap", "(missing)", "cap",
                "This shop prints a Hard Sell line but no Selling Cap line; every other Hard Sell shop prints both.")
        if hs and sc:
            for k in ("normal", "cheap", "expensive"):
                h, cap = parse_gp(hs[k].replace(" gp", "")), parse_gp(sc[k].replace(" gp", ""))
                if h is not None and cap is not None and cap != 2 * h:
                    add(s["id"], "(Selling Cap line)", f"sellingCap.{k}", sc[k], "cap",
                        f"Selling Cap is printed as twice the Hard Sell everywhere else; here {sc[k]} against Hard Sell {hs[k]} "
                        f"would be {2 * h} gp.")
    if no_unit:
        add(no_unit[0], "(Hard Sell line)", "hardSell.expensive", "e.g. 1500", "unit",
            "The Expensive amount of the Hard Sell line is printed without 'gp' (Normal and Cheap have it). "
            "Same in every shop with a Hard Sell line: " + ", ".join(no_unit) + ".")

    for shop, item, field, printed, note in TEXT_ISSUES:
        add(shop, item, field, printed, "typo", note)
    return issues


def issues_markdown(issues, unclassified):
    kinds = [("typo", "Probable typos and misspellings"), ("order", "Price order (Cheap above Normal, or Normal above Expensive)"),
             ("ratio", "Cheap and Expensive far from 75% and 150% of Normal (report only)"),
             ("cap", "Hard Sell and Selling Cap lines"), ("unit", "Missing units"),
             ("format", "Formatting inconsistencies"), ("missing", "Blank price cells"),
             ("marks", "Availability marks"), ("duplicate", "Duplicate names")]
    out = ["# Source issues in D&D Shop Catalog V-1.8", "",
           "Everything below is printed as such in the PDF and is stored as printed in `src/data/shop-catalog.ts`. "
           "Nothing was corrected. The same list is exported as `SOURCE_ISSUES`, and the Prices page shows a "
           "'check source' marker on flagged items.", "",
           f"Total issues: {len(issues)}.", ""]
    for k, title in kinds:
        rows = [i for i in issues if i["kind"] == k]
        if not rows:
            continue
        out += [f"## {title} ({len(rows)})", "", "| Shop | Item | Field | Printed | Note |", "|---|---|---|---|---|"]
        for i in rows:
            esc = lambda t: str(t).replace("|", "\\|")
            out.append(f"| {i['shop']} | {esc(i['item'])} | {i['field']} | {esc(i['printed'])} | {esc(i['note'])} |")
        out.append("")
    if unclassified:
        out += ["## Lines the extractor could not classify", ""]
        out += [f"- p{u['page']} {u['shop']}: {u['text']}" for u in unclassified]
    return "\n".join(out) + "\n"


# ---------------------------------------------------------------------------
# TypeScript generation (run once; the TS file is then hand-reviewed)
# ---------------------------------------------------------------------------

def q(s):
    return "'" + s.replace("\\", "\\\\").replace("'", "\\'") + "'"


def ts_cell(c):
    if not c:
        return "null"
    return f"{{ text: {q(c['text'])}, cp: {c['cp']} }}" if "cp" in c else f"{{ text: {q(c['text'])} }}"


def ts_mark(m):
    return q(m) if m else "null"


def ts_cap(c):
    return f"{{ normal: {q(c['normal'])}, cheap: {q(c['cheap'])}, expensive: {q(c['expensive'])} }}"


def write_ts(path, result, ordered_shops):
    items, issues, ref = result["items"], result["issues"], result["reference"]
    ids = [s["id"] for s in ordered_shops]
    L = []
    L.append("/**\n * Shop price catalog for the DM Prices page.\n *\n"
             " * Source: \"D&D Shop Catalog, V-1.8\" (PDF, 9 pages), created by Reddit user /u/jrobharing, edited and\n"
             " * added to by Reddit user /u/Inalisk, additional content created by /u/Shinotama. Kept in Docs/ as\n"
             " * \"D&D Shop Catalog, V-1.8.pdf\".\n *\n"
             " * THIRD-PARTY FAN CONTENT, NOT OFFICIAL D&D RULES. Its prices differ from the Player's Handbook\n"
             " * Equipment chapter and the app's own equipment data (src/data/equipment.ts, weapons.ts, armor.ts), which\n"
             " * are not changed by this file. No game mechanic is implemented from it: every price cell is shown as\n"
             " * printed. rules-compliance: nothing is invented; typos and inconsistencies in the PDF are recorded in\n"
             " * SOURCE_ISSUES and are NOT corrected.\n *\n"
             " * Extracted once by scripts/extract-shop-catalog.py (PyMuPDF word coordinates) and hand-reviewed against\n"
             " * rendered page images. This file is the source of truth; there is no runtime PDF dependency.\n *\n"
             " * Page to shop map: p1 Blacksmith/Armory, Fletcher/Bowyer, Leatherworker. p2 Temple/Faith Supplies,\n"
             " * Spellcaster Availability, Book Prices, General Store. p3 Adventuring Supplies, Water-side Theme,\n"
             " * Magical Theme. p4 Shady Dealer Theme, Art and Games Theme, Tailor/Textiles, Transportation.\n"
             " * p5 Jeweler/Stonecutter, Gemstone Availability. p6 Potion Shop, Potion Availability, Arcane Shop,\n"
             " * Spell Scroll/ Gem Availability. p7 Common Meal & Inn Prices, Market Produce/ Foods. p8 Creature\n"
             " * Parts Values, High End Clothing, Special Materials (Leather Armor Pieces), Special Crafting\n"
             " * Materials. p9 Tattoo Shop, Tattoo Availability.\n *\n"
             " * Price cells: `text` is the printed cell. `cp` (integer copper, 1 gp = 100 cp, 1 sp = 10 cp; PHB 2024\n"
             " * Coins table) is set only for cells that are exactly 'N gp', 'N sp' or 'N cp' and is used for sorting\n"
             " * only. Cells such as 'CR% N.', 'X4', '+1 gp', 'See Spell' and '(n/a)' stay text-only.\n *\n"
             " * Columns: Meals, Market Produce/ Foods and Special Materials print 'Value (Normal) / (Low) / (High)'\n"
             " * or 'Cost'; all are stored as normal / cheap / expensive. Tables without locale columns (none in the\n"
             " * item shops; Creature Parts is a reference table) use null marks. The Temple 'O' mark (only clergy and\n"
             " * proven devout) is stored as 'clergy'.\n */")
    L.append("")
    L.append("export type ShopId =\n" + "\n".join(f"  | {q(i)}" for i in ids) + ";")
    L.append("""
export interface PriceCell {
  /** The cell exactly as printed. */
  text: string;
  /** Integer copper, only for plain 'N gp', 'N sp' or 'N cp' cells. Used for sorting only. */
  cp?: number;
}

/** 'yes' = X, 'clergy' = O (only clergy and proven devout of the associated religion). */
export type LocaleMark = 'yes' | 'clergy' | null;

export interface ShopItem {
  id: string;
  shop: ShopId;
  /** Heading path above the item, for example ['Armor', 'Light Armor']. */
  section: string[];
  name: string;
  normal: PriceCell | null;
  cheap: PriceCell | null;
  expensive: PriceCell | null;
  limitedStock: boolean;
  rural: LocaleMark;
  urban: LocaleMark;
  premium: LocaleMark;
  note?: string;
}

export interface ShopCaps {
  normal: string;
  cheap: string;
  expensive: string;
}

export interface ShopInfo {
  id: ShopId;
  name: string;
  /** Text of the Hard Sell (daily) line, as printed. */
  hardSell?: ShopCaps;
  /** Text of the Selling Cap (daily) line, as printed. */
  sellingCap?: ShopCaps;
  /** The shop prints 'Trade goods accepted.' */
  tradeGoods?: boolean;
  note?: string;
}

export interface ReferenceTable {
  id: string;
  title: string;
  columns: string[];
  rows: string[][];
  note?: string;
}

export type SourceIssueKind =
  | 'typo' | 'order' | 'ratio' | 'cap' | 'unit' | 'format' | 'missing' | 'marks' | 'duplicate';

export interface SourceIssue {
  shop: ShopId;
  /** Id of the item in SHOP_ITEMS when the issue belongs to one row. */
  itemId?: string;
  item: string;
  field: string;
  printed: string;
  kind: SourceIssueKind;
  note: string;
}

export const ATTRIBUTION =
  'Price list: D&D Shop Catalog V-1.8, created by Reddit user /u/jrobharing, edited and added to by Reddit user /u/Inalisk. ' +
  'Additional content created by /u/Shinotama. Third-party fan content, not official D&D rules; prices differ from the Player\\'s Handbook.';
""")
    L.append("export const SHOPS: ShopInfo[] = [")
    for s in ordered_shops:
        parts = [f"id: {q(s['id'])}", f"name: {q(s['name'])}"]
        if "hardSell" in s:
            parts.append(f"hardSell: {ts_cap(s['hardSell'])}")
        if "sellingCap" in s:
            parts.append(f"sellingCap: {ts_cap(s['sellingCap'])}")
        if s.get("tradeGoods"):
            parts.append("tradeGoods: true")
        if s.get("note"):
            parts.append(f"note: {q(s['note'])}")
        L.append("  {\n    " + ",\n    ".join(parts) + ",\n  },")
    L.append("];\n")
    L.append("export const SHOP_ITEMS: ShopItem[] = [")
    for it in items:
        sec = "[" + ", ".join(q(x) for x in it["section"]) + "]"
        L.append(f"  {{ id: {q(it['id'])}, shop: {q(it['shop'])}, section: {sec}, name: {q(it['name'])}, "
                 f"normal: {ts_cell(it['normal'])}, cheap: {ts_cell(it['cheap'])}, expensive: {ts_cell(it['expensive'])}, "
                 f"limitedStock: {'true' if it['limitedStock'] else 'false'}, rural: {ts_mark(it['rural'])}, "
                 f"urban: {ts_mark(it['urban'])}, premium: {ts_mark(it['premium'])} }},")
    L.append("];\n")
    L.append("export const REFERENCE_TABLES: ReferenceTable[] = [")
    for r in ref:
        L.append("  {")
        L.append(f"    id: {q(r['id'])},")
        L.append(f"    title: {q(r['title'])},")
        L.append("    columns: [" + ", ".join(q(c) for c in r["columns"]) + "],")
        L.append("    rows: [")
        for row in r["rows"]:
            L.append("      [" + ", ".join(q(c) for c in row) + "],")
        L.append("    ],")
        if r.get("note"):
            L.append(f"    note: {q(r['note'])},")
        L.append("  },")
    L.append("];\n")
    L.append("export const SOURCE_ISSUES: SourceIssue[] = [")
    for i in issues:
        parts = [f"shop: {q(i['shop'])}"]
        if i.get("itemId"):
            parts.append(f"itemId: {q(i['itemId'])}")
        parts += [f"item: {q(i['item'])}", f"field: {q(i['field'])}", f"printed: {q(i['printed'])}",
                  f"kind: {q(i['kind'])}", f"note: {q(i['note'])}"]
        L.append("  { " + ", ".join(parts) + " },")
    L.append("];")
    pathlib.Path(path).write_text("\n".join(L) + "\n", encoding="utf-8")

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default=DEFAULT_PDF)
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--ts", help="write the TypeScript data module to this path (one-time generation)")
    ap.add_argument("--issues-md", help="write the source issues markdown to this path")
    a = ap.parse_args()
    res = run(a.pdf, pathlib.Path(a.out), None)
    first_index = {}
    for n, it in enumerate(res["items"]):
        first_index.setdefault(it["shop"], n)
    ordered = sorted((s for s in res["shops"] if s["id"] in first_index), key=lambda s: first_index[s["id"]])
    for s in ordered:
        s["tradeGoods"] = bool(s.get("tradeGoods"))
    res["issues"] = build_issues(ordered, res["items"])
    print(f"Source issues found: {len(res['issues'])} " + str(dict(collections.Counter(i['kind'] for i in res['issues']))))
    pathlib.Path(a.out, "extracted.json").write_text(json.dumps(res, indent=1, ensure_ascii=False), encoding="utf-8")
    if a.issues_md:
        pathlib.Path(a.issues_md).write_text(issues_markdown(res["issues"], res["unclassified"]), encoding="utf-8")
    if a.ts:
        write_ts(a.ts, res, ordered)
        print("wrote", a.ts)






