"""Build karate_tree.json, CSVs and karate_tree.db from data/source/*.txt (standard library only)."""
import csv, json, re, sqlite3, unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from itertools import combinations
from pathlib import Path

HERE = Path(__file__).parent
SRC = HERE / "source"
OPS = {" ?> ": "uncertain", " ~> ": "unclear", " *> ": "group", " <> ": "mutual", " > ": "direct"}


def lines(name):
    for n, raw in enumerate((SRC / name).read_text().splitlines(), 1):
        if raw.strip() and not raw.startswith("#"):
            yield n, raw.strip()


def slug(name):
    text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text.replace("'", "")).strip("-")


def split_people(text, sep):
    """Split on sep, ignoring separators inside {...}."""
    return [p.strip() for p in re.split(re.escape(sep) + r"(?![^{]*\})", text) if p.strip()]


def parse_person(text):
    text, _, doubt = text.partition("!")
    note = re.search(r"\{(.*?)\}", text)
    dates = re.search(r"\[(.*?)\]", text)
    name = re.sub(r"\{.*?\}|\[.*?\]", "", text).strip()
    return dict(name=name, dates=dates and dates[1], doubt=doubt.strip() or None,
                notes=[x.strip() for x in note[1].split(";")] if note else [])


def parse_years(printed):
    """(birth, death), each None unless every printed date for the person agrees on it."""
    births, deaths = set(), set()
    for text in " or ".join(printed).split(" or "):
        text = text.strip()
        year = lambda s: int(m[0]) if (m := re.match(r"\d{4}", s.replace("c.", "").strip())) else None
        if text.startswith("d."):
            deaths.add(year(text[2:]))
        elif text.startswith("b."):
            births.add(year(re.sub(r"b\.\s*(about)?", "", text)))
        elif "-" in text:
            birth, _, death = text.partition("-")
            births.add(year(birth))
            deaths.add(year(death))
    births.discard(None)
    deaths.discard(None)
    return births.pop() if len(births) == 1 else None, deaths.pop() if len(deaths) == 1 else None


def load_aliases():
    rules, maybe = {}, []
    for n, line in lines("aliases.txt"):
        if " ?= " in line:
            pair, reason = line.split(" | ")
            maybe.append((*pair.split(" ?= "), reason))
            continue
        canonical, variants = line.split(" = ")
        for v in variants.split(";"):
            rules[v.strip()] = canonical
    return rules, maybe


def main():
    rules, maybe = load_aliases()
    used, sections, mentions, edges = set(), [], defaultdict(list), {}
    annotations, blurry = [], {}

    def annotate(kind, detail, section=None, person=None, other=None, style=None):
        """person alone is about that person. person + other is a pair, or teacher + student."""
        key = ":".join(x for x in (kind, person, other, style, section) if x)
        annotations.append(dict(id=key, type=kind, person=person, other=other, style=style,
                                section=section, detail=detail))

    def resolve(raw, section):
        p = parse_person(raw)
        canonical = p["name"]
        for key in (f"{section}:{p['name']}", p["name"]):
            if key in rules:
                used.add(key)
                canonical = rules[key]
                break
        mentions[canonical].append({**p, "section": section})
        return canonical

    for n, line in lines("chart.txt"):
        if line.startswith("== "):
            sid, title, era = line[3:].split(" | ")
            sections.append(dict(id=sid, title=title, era=era, notes=[]))
        elif line.startswith("blurry: "):
            blurry[sections[-1]["id"]] = line[8:]
        elif line.startswith("note: "):
            sections[-1]["notes"].append(line[6:])
        else:
            line, _, why = line.partition(" ## ")
            bare = re.sub(r"!.*?(?= \?> | ~> | \*> | <> | > |;|$)", lambda m: " " * len(m[0]), line)
            hits = [(bare.index(op), op) for op in OPS if op in bare]
            if not hits:
                raise SystemExit(f"chart.txt:{n}: no relationship operator")
            at, op = min(hits)
            sid = sections[-1]["id"]
            teachers = [resolve(t, sid) for t in split_people(line[:at], " + ")]
            for student in [resolve(s, sid) for s in split_people(line[at + len(op):], ";")]:
                for teacher in teachers:
                    if teacher == student:
                        raise SystemExit(f"chart.txt:{n}: {teacher} teaches themselves")
                    edges[(teacher, student, sid)] = OPS[op]
                    if OPS[op] == "unclear":
                        annotate("connection_unclear", why, sid, slug(teacher), slug(student))
                    elif OPS[op] == "uncertain":
                        annotate("questioned_on_chart", "dashed line or question mark on the chart", sid,
                                 slug(teacher), slug(student))

    people = []
    for name, seen in sorted(mentions.items()):
        dates = Counter(m["dates"] for m in seen if m["dates"])
        printed = [d for d, _ in dates.most_common()]
        birth, death = parse_years(printed)
        doubts = {m["section"]: m["doubt"] for m in seen if m["doubt"]}
        for sid, doubt in doubts.items():
            annotate("reading_unclear", doubt, sid, slug(name))
        found_in = list(dict.fromkeys(m["section"] for m in seen))
        if not doubts and all(s in blurry for s in found_in):
            annotate("blurry_area", "; ".join(blurry[s] for s in found_in), found_in[0], slug(name))
        shape = lambda d: re.sub(r"\?|c\. |\s", "", d)
        if len({shape(d) for d in printed}) > 1:
            annotate("dates_conflict", " / ".join(printed), None, slug(name))
        elif any(re.search(r"\?|c\.|or|about|…|^\d{4}$", d) for d in printed):
            annotate("dates_unclear", " / ".join(printed), None, slug(name))
        people.append(dict(
            id=slug(name), name=name,
            printed_names=sorted({m["name"] for m in seen} - {name}),
            birth_year=birth,
            death_year=death,
            dates_printed=printed,
            notes=list(dict.fromkeys(x for m in seen for x in m["notes"])),
            sections=found_in,
        ))
    ids = Counter(p["id"] for p in people)
    if dup := [i for i, c in ids.items() if c > 1]:
        raise SystemExit(f"duplicate ids: {dup}")

    merged = defaultdict(lambda: dict(sections=[], kinds=[]))
    for (t, s, sid), kind in edges.items():
        merged[(slug(t), slug(s))]["sections"].append(sid)
        merged[(slug(t), slug(s))]["kinds"].append(kind)
    strength = ["direct", "mutual", "group", "uncertain", "unclear"]
    relationships = [dict(teacher=t, student=s, kind=min(v["kinds"], key=strength.index), sections=v["sections"])
                     for (t, s), v in merged.items()]

    styles, style_edges = {}, []
    for n, line in lines("styles.txt"):
        parent, children = line.split(" > ")
        for child in children.split("; "):
            child, _, doubt = child.partition(" !")
            if doubt:
                annotate("style_unclear", doubt, None, style=slug(child))
            styles[slug(parent)], styles[slug(child)] = parent, child
            style_edges.append(dict(source=slug(parent), derived=slug(child)))

    annotate("section_number_unclear", "the digit is worn off; 7 is the only number missing from the C series", "C-7")
    for a, b, reason in maybe:
        for name in (a, b):
            if slug(name) not in ids:
                raise SystemExit(f"aliases.txt: unknown person {name}")
        annotate("possible_duplicate", reason, None, slug(a), slug(b))
    by_id = {p["id"]: p for p in people}
    for r in relationships:
        t, s = by_id[r["teacher"]], by_id[r["student"]]
        if t["death_year"] and s["birth_year"] and s["birth_year"] + 5 > t["death_year"]:
            why = f"student born {s['birth_year']}, teacher died {t['death_year']}"
        elif t["birth_year"] and s["birth_year"] and t["birth_year"] > s["birth_year"]:
            why = f"teacher born {t['birth_year']}, student born {s['birth_year']}"
        else:
            continue
        annotate("dates_inconsistent", why, None, t["id"], s["id"])
    if dup := [k for k, c in Counter(a["id"] for a in annotations).items() if c > 1]:
        raise SystemExit(f"duplicate annotation ids: {dup}")
    # Flags for the app: a person is flagged by anything about them, a link only by notes on that link.
    pair_types = {"connection_unclear", "questioned_on_chart", "dates_inconsistent"}
    flagged = {x for a in annotations if a["type"] not in pair_types for x in (a["person"], a["other"])}
    flagged_links = {(a["person"], a["other"]) for a in annotations if a["type"] in pair_types}
    for p in people:
        p["needs_review"] = p["id"] in flagged
    for r in relationships:
        r["needs_review"] = (r["teacher"], r["student"]) in flagged_links
    if stale := set(rules) - used:
        raise SystemExit(f"aliases.txt: never matched: {sorted(stale)}")

    write(people, relationships, sections, styles, style_edges, annotations)
    report(people, relationships, sections, styles, annotations)


def write(people, rels, sections, styles, style_edges, annotations):
    (HERE / "karate_tree.json").write_text(json.dumps(dict(
        source="Karateka Keizu, Oriental Culture Chart #25, W. M. Hawley, research by John Sells, 2000",
        sections=sections, people=people, relationships=rels, annotations=annotations,
        styles=[dict(id=i, name=n) for i, n in styles.items()], style_relationships=style_edges,
    ), indent=2, ensure_ascii=False))
    flat = lambda row: {k: " | ".join(v) if isinstance(v, list) else v for k, v in row.items()}
    db_path = HERE / "karate_tree.db"
    db_path.unlink(missing_ok=True)
    db = sqlite3.connect(db_path)
    db.executescript("""
        CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL, printed_names TEXT, birth_year INT,
            death_year INT, dates_printed TEXT, notes TEXT, sections TEXT, needs_review INT NOT NULL);
        CREATE TABLE relationships (teacher TEXT NOT NULL REFERENCES people, student TEXT NOT NULL REFERENCES people,
            kind TEXT NOT NULL, sections TEXT NOT NULL, needs_review INT NOT NULL, PRIMARY KEY (teacher, student));
        CREATE INDEX rel_student ON relationships (student);
        CREATE TABLE sections (id TEXT PRIMARY KEY, title TEXT, era TEXT, notes TEXT);
        CREATE TABLE annotations (id TEXT PRIMARY KEY, type TEXT NOT NULL, person TEXT REFERENCES people,
            other TEXT REFERENCES people, style TEXT REFERENCES styles, section TEXT REFERENCES sections, detail TEXT);
        CREATE INDEX ann_person ON annotations (person);
        CREATE INDEX ann_other ON annotations (other);
        CREATE TABLE styles (id TEXT PRIMARY KEY, name TEXT);
        CREATE TABLE style_relationships (source TEXT REFERENCES styles, derived TEXT REFERENCES styles);
    """)
    for name, rows in dict(people=people, relationships=rels, sections=sections, annotations=annotations,
                           styles=[dict(id=i, name=n) for i, n in styles.items()],
                           style_relationships=style_edges).items():
        rows = [flat(r) for r in rows]
        db.executemany(f"INSERT INTO {name} VALUES ({','.join('?' * len(rows[0]))})", [tuple(r.values()) for r in rows])
        if name in ("people", "relationships", "annotations"):
            with open(HERE / f"{name}.csv", "w", newline="") as f:
                w = csv.DictWriter(f, rows[0].keys())
                w.writeheader()
                w.writerows(rows)
    db.commit()
    db.close()


def report(people, rels, sections, styles, annotations):
    by_id = {p["id"]: p for p in people}
    out = ["# Things to review", "", "Generated by `build.py`. Fix the files in `source/` and rebuild.", ""]

    def block(title, rows):
        out.extend([f"## {title} ({len(rows)})", "", *[f"- {r}" for r in rows], ""])

    for kind in dict.fromkeys(a["type"] for a in annotations):
        rows = []
        for a in (a for a in annotations if a["type"] == kind):
            who = " / ".join(by_id[x]["name"] for x in (a["person"], a["other"]) if x) or styles.get(a["style"], "")
            rows.append(f"{who} {'(' + a['section'] + ')' if a['section'] else ''}: {a['detail']}".strip())
        block(kind.replace("_", " ").capitalize(), rows)
    block("Similar names kept separate", [f"{a['name']} / {b['name']}" for a, b in combinations(people, 2)
          if SequenceMatcher(None, a["name"], b["name"]).ratio() > 0.9])
    kids = defaultdict(set)
    for r in rels:
        if r["kind"] != "mutual":
            kids[r["teacher"]].add(r["student"])
    state, loops = {}, []

    def visit(node, path):
        state[node] = 1
        for k in kids[node]:
            if state.get(k) == 1:
                loops.append(" > ".join(by_id[x]["name"] for x in [*path[path.index(k):], k]))
            elif k not in state:
                visit(k, path + [k])
        state[node] = 2
    for p in people:
        if p["id"] not in state:
            visit(p["id"], [p["id"]])
    block("Loops in the hierarchy", loops)
    (HERE / "REVIEW.md").write_text("\n".join(out))
    print(f"{len(people)} people, {len(rels)} relationships, {len(sections)} sections, {len(styles)} styles")
    print(*[l[3:] for l in out if l.startswith("## ")], sep="\n")


if __name__ == "__main__":
    main()
