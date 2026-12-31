"""Check coverage and the exact text reviewed. Literary judgments stay with the editor."""
import csv
import hashlib
import json
import re
from pathlib import Path
from statistics import mean
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
MEMORY = ROOT / "world/memory"
POLITICS = ROOT / "world/politics"
REPORT = ROOT / "reports/cultural-memory"
CHAPTERS = {
    "C": ("cultures", 46), "E": ("events", 56), "R": ("faiths", 44),
    "H": ("houses", 21), "N": ("networks", 17), "U": ("cities", 34),
    "L": ("locals", 150),
}
CAPS = {
    "Continuity": 15, "Cultural memory": 10, "Perspectives": 15,
    "Consequences": 10, "Everyday life": 10, "Physical traces and customs": 10,
    "Witnesses and magic": 5, "Play": 10, "Emotional stakes": 10, "Clarity": 5,
}


def require(test, issue):
    if not test:
        raise ValueError(issue)


def read(path):
    return path.read_text(encoding="utf-8")


def anchor(text):
    return re.sub(r"[^\w -]", "", text.lower()).replace(" ", "-")


def entries():
    catalogue = {}
    index = read(MEMORY / "index.md").splitlines()
    for prefix, (name, count) in CHAPTERS.items():
        file = name + ".md"
        lines = read(MEMORY / file).splitlines()
        starts = [i for i, line in enumerate(lines) if line.startswith("## ")]
        require(len(starts) == count, file + " inventory changed")
        for n, (a, b) in enumerate(zip(starts, starts[1:] + [len(lines)]), 1):
            heading = lines[a][3:]
            key, title = heading.split(" · ", 1)
            expected = f"L{n:03d}" if prefix == "L" else f"{prefix}{n:02d}"
            require(key == expected and title, "Expected " + expected)
            while not lines[b-1].strip():
                b -= 1
            link = f"- [{heading}]({file}#{anchor(heading)}) · {a+1}–{b}"
            require(index.count(link) == 1, "Check index for " + key)
            catalogue[key] = (title, file, a+1, b, "\n".join(lines[a:b]))
    require(sum(line.startswith("- [") for line in index) == len(catalogue), "Extra index entry")
    return catalogue


def review(catalogue):
    scores = {}
    with (REPORT / "scorecard.csv").open(encoding="utf-8", newline="") as stream:
        for row in csv.DictReader(stream):
            key = row["ID"]
            require(key in catalogue and key not in scores, "Unexpected row " + key)
            title, file, first, last, body = catalogue[key]
            identity = row["Entry"], row["Chapter"], int(row["First line"]), int(row["Last line"])
            require(identity == (title, file, first, last), key + " location changed")
            require(hashlib.sha256(body.encode()).hexdigest() == row["Entry SHA256"],
                    key + " text changed. Reassess the entry before changing its digest.")
            require(row["Review note"].strip(), key + " missing review")
            require(all(0 <= int(row[k]) <= cap for k, cap in CAPS.items()), key + " invalid points")
            total = sum(int(row[k]) for k in CAPS)
            require(total == int(row["Total"]) and total >= 90, key + " total or threshold")
            scores[key] = total
    require(scores.keys() == catalogue.keys(), "Missing review rows")
    return scores


def check_sources(catalogue):
    base = json.loads(read(ROOT / "world/baselines/new-unnamed-world-v2.json"))
    geo = {row["id"]: row for row in base["geography"]}
    cities = {k: r["name"] for k, r in geo.items() if r["kind"] in ("city", "city_state")}
    owners = [r[0] for k, r in catalogue.items() if k[0] in "CHN"]
    for row in base["factions"]:
        name = row["name"]
        alias = {"Veyr": "Veyran Commonwealth"}.get(name, name)
        require(any(re.search(r"\b" + re.escape(alias) + r"\b", title) for title in owners), name)
    for key, (title, _, _, _, body) in catalogue.items():
        if not key.startswith("U"):
            continue
        city, district = re.findall(r"\x60((?:atlas|city)\.[^\x60]+)\x60", body)
        require(cities.pop(city) == title, key + " city")
        d = geo[district]
        require(d["kind"] == "district" and d["name"].startswith(title + " / "), key + " district")
        path = d["source"]["path"]
        district_name = d["name"].split(" / ", 1)[1]
        require(f"[{district_name}](../../{path})" in body, key + " district link")
        data = json.loads(read(ROOT / path))
        require(any(a["name"] == district_name and d["source"]["anchor"] == '"id": "' + a["id"] + '"'
                    for a in data["districts"]), key + " mapped district")
    require(not cities, "Missing cities " + str(cities))
    history = [line.split("|")[2].strip() for line in read(POLITICS / "history.md").splitlines()
               if line.startswith("| ")][2:]
    require(history == [catalogue[f"E{i:02d}"][0] for i in range(1, 36)], "Timeline changed")
    status = read(POLITICS / "foundations-divinity.md").split("# Divine status\n")[1].split("# Souls")[0]
    gods = [line.split("|")[1].strip() for line in status.splitlines() if line.startswith("| ")][2:]
    titles = [catalogue[f"R{i:02d}"][0] for i in range(1, 13)]
    require(len(gods) == len(titles) and all(any(t.startswith(g + " ") for t in titles)
                                              for g in gods), "Divine status register changed")
    n, region = 0, ""
    for line_no, line in enumerate(read(POLITICS / "minor-polities.md").splitlines(), 1):
        if line.startswith("## "):
            region = line[3:]
        match = re.match(r"^- \*\*(.*?)\*\* — (.*?)\.\* ", line)
        if match:
            n += 1
            title, status = match.groups()
            entry = catalogue[f"L{n:03d}"]
            source = f"[{region}](../politics/minor-polities.md?plain=1#L{line_no}) · {status.replace('*', '')} ·"
            require(title == entry[0] and source in entry[-1], title + " origin or status")
    require(n == CHAPTERS["L"][1], "Minor register changed")


def links():
    known = {}
    paths = [*MEMORY.glob("*.md"), POLITICS / "start-here.md", REPORT / "README.md"]
    for file in paths:
        for raw in re.findall(r"\]\(([^)]+)\)", read(file)):
            link = urlsplit(raw)
            path = (file.parent / link.path).resolve() if link.path else file
            require(ROOT in path.parents and path.is_file(), f"{file.name} missing {raw}")
            if not link.fragment:
                continue
            if re.fullmatch(r"L\d+", link.fragment):
                require(1 <= int(link.fragment[1:]) <= len(read(path).splitlines()), raw)
                continue
            if path not in known:
                known[path] = {anchor(h) for h in re.findall(r"^#+ (.*)$", read(path), re.M)}
            require(link.fragment in known[path], f"{file.name} bad heading {raw}")


def main():
    catalogue = entries()
    scores = review(catalogue)
    check_sources(catalogue)
    links()
    for prefix, (chapter, _) in CHAPTERS.items():
        values = [s for k, s in scores.items() if k.startswith(prefix)]
        print(f"{chapter}: {len(values)} entries, {min(values)}–{max(values)}, mean {mean(values):.2f}")
    values = list(scores.values())
    print(f"Verified {len(values)} entries, {min(values)}–{max(values)}, mean {mean(values):.2f}")


if __name__ == "__main__":
    main()
