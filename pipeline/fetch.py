"""Download the source data into pipeline/cache. Run before build.py.

Usage: python pipeline/fetch.py [--refresh]
Files already in the cache are kept unless --refresh is given. Terrain tiles
are fetched by build.py, which knows which ones it needs.
"""

from __future__ import annotations

import json
import re
import sys
import time
from pathlib import Path

import requests
import yaml

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "cache"

# A generic client name: no personal details go to outside services.
HEADERS = {"User-Agent": "geo-data-pipeline/1.0 (python-requests)"}

NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
NE_FILES = [
    # The German point of view, the family's European view (see DECISIONS.md).
    "ne_10m_admin_0_countries_deu",
    "ne_10m_lakes",
    "ne_10m_rivers_lake_centerlines",
    "ne_10m_rivers_europe",
    "ne_10m_rivers_north_america",
    "ne_10m_rivers_australia",
]
SPARQL = "https://query.wikidata.org/sparql"
WIKIPEDIA = "https://en.wikipedia.org/w/api.php"
LIST_PAGE = "List_of_elevation_extremes_by_country"
LANGUAGES = ["en", "es", "fr", "de"]


def get(url: str, **params) -> requests.Response:
    for attempt in range(6):
        response = requests.get(url, params=params or None, headers=HEADERS, timeout=180)
        if response.status_code in (429, 500, 502, 503, 504):
            wait = int(response.headers.get("Retry-After", "0") or 0)
            time.sleep(max(wait, 5 * (attempt + 1)))
            continue
        response.raise_for_status()
        return response
    response.raise_for_status()
    return response


def save(name: str, data) -> None:
    (CACHE / name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")


def sparql(query: str) -> list[dict]:
    rows = get(SPARQL, query=query, format="json").json()["results"]["bindings"]
    return [{key: value["value"] for key, value in row.items()} for row in rows]


def values(items) -> str:
    return " ".join(items)


def fetch_natural_earth(refresh: bool) -> None:
    for name in NE_FILES:
        path = CACHE / f"{name}.geojson"
        if refresh or not path.exists():
            print("Natural Earth:", name)
            path.write_bytes(get(f"{NE}{name}.geojson").content)


def fetch_wikidata(codes: list[str], overrides: dict) -> None:
    """The highest point of each country, then everything about those points."""
    quoted = values(f'"{code}"' for code in codes)
    countries = sparql(
        f"""SELECT ?code ?country ?peak WHERE {{
  VALUES ?code {{ {quoted} }}
  ?country wdt:P297 ?code .
  ?country wdt:P610 ?peak .
}}"""
    )
    wanted = {row["peak"].rsplit("/", 1)[1] for row in countries}
    wanted |= {entry["qid"] for entry in overrides.values() if "qid" in entry}
    peaks = values(f"wd:{qid}" for qid in sorted(wanted))

    facts = sparql(
        f"""SELECT ?peak ?coord ?elevation ?range ?article WHERE {{
  VALUES ?peak {{ {peaks} }}
  OPTIONAL {{ ?peak wdt:P625 ?coord }}
  OPTIONAL {{
    ?peak p:P2044 ?statement .
    ?statement a wikibase:BestRank ; psn:P2044/wikibase:quantityAmount ?elevation .
  }}
  OPTIONAL {{ ?peak wdt:P4552 ?range }}
  OPTIONAL {{ ?article schema:about ?peak ; schema:isPartOf <https://en.wikipedia.org/> }}
}}"""
    )
    volcanoes = sparql(
        f"""SELECT DISTINCT ?peak WHERE {{
  VALUES ?peak {{ {peaks} }}
  ?peak wdt:P31/wdt:P279* wd:Q8072 .
}}"""
    )
    ranges = {row["range"].rsplit("/", 1)[1] for row in facts if "range" in row}
    ranges |= {entry["range_qid"] for entry in overrides.values() if "range_qid" in entry}
    labelled = values(f"wd:{qid}" for qid in sorted(wanted | ranges))
    languages = ", ".join(f'"{language}"' for language in LANGUAGES + ["mul"])
    # Not `sparql`: it would drop the language of each label.
    raw = get(
        SPARQL,
        query=f"""SELECT ?item ?label WHERE {{
  VALUES ?item {{ {labelled} }}
  ?item rdfs:label ?label .
  FILTER(LANG(?label) IN ({languages}))
}}""",
        format="json",
    ).json()["results"]["bindings"]
    names: dict[str, dict[str, str]] = {}
    for row in raw:
        qid = row["item"]["value"].rsplit("/", 1)[1]
        names.setdefault(qid, {})[row["label"]["xml:lang"]] = row["label"]["value"]

    save(
        "wikidata.json",
        {
            "countries": countries,
            "peaks": facts,
            "volcanoes": [row["peak"].rsplit("/", 1)[1] for row in volcanoes],
            "names": names,
        },
    )


def parse_list(text: str) -> list[dict]:
    """Rows of the Wikipedia table: ISO 3166 alpha-3, summit article, height."""
    rows = []
    for block in text.split("\n|-"):
        code = re.search(r"\{\{(?:flag\|)?([A-Z]{3})\}\}", block)
        if not code:
            continue
        rest = block[code.end() :]
        # Footnotes hold links of their own.
        previous = None
        while previous != rest:
            previous = rest
            rest = re.sub(r"\{\{efn[^{}]*(\{\{[^{}]*\}\})*[^{}]*\}\}", "", rest)
            rest = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", rest, flags=re.S)
        # Only the summit's own cell: the row goes on to the lowest point.
        cell = rest.split("{{epi/moft")[0]
        link = re.search(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]", cell)
        height = re.search(r"\{\{epi/moft\|\s*(-?[\d,.]+)", rest)
        if link and height:
            rows.append(
                {
                    "iso3": code.group(1),
                    "article": link.group(1).strip(),
                    "elevation": float(height.group(1).replace(",", "")),
                }
            )
    return rows


def coordinates_of(titles: list[str]) -> dict[str, list[float]]:
    found: dict[str, list[float]] = {}
    for start in range(0, len(titles), 40):
        batch = titles[start : start + 40]
        data = get(
            WIKIPEDIA,
            action="query",
            prop="coordinates",
            colimit="max",
            redirects=1,
            titles="|".join(batch),
            format="json",
            formatversion=2,
        ).json()["query"]
        alias = {title: title for title in batch}
        for step in ("normalized", "redirects"):
            for move in data.get(step, []):
                for original, current in alias.items():
                    if current == move["from"]:
                        alias[original] = move["to"]
        pages = {
            page["title"]: page["coordinates"][0]
            for page in data.get("pages", [])
            if page.get("coordinates")
        }
        for original, current in alias.items():
            if current in pages:
                found[original] = [pages[current]["lat"], pages[current]["lon"]]
    return found


def fetch_wikipedia() -> None:
    text = get(
        WIKIPEDIA,
        action="parse",
        page=LIST_PAGE,
        prop="wikitext",
        format="json",
        formatversion=2,
    ).json()["parse"]["wikitext"]
    rows = parse_list(text)
    coordinates = coordinates_of(sorted({row["article"] for row in rows}))
    for row in rows:
        row["coordinates"] = coordinates.get(row["article"])
    save("wikipedia.json", rows)


def main() -> None:
    refresh = "--refresh" in sys.argv
    CACHE.mkdir(exist_ok=True)
    config = yaml.safe_load((ROOT / "config.yaml").read_text(encoding="utf-8"))
    overrides = yaml.safe_load((ROOT / "overrides.yaml").read_text(encoding="utf-8")) or {}
    # Statle's code for Greece is EL; everyone else says GR.
    codes = ["GR" if code == "EL" else code for code in config["countries"]]

    fetch_natural_earth(refresh)
    if refresh or not (CACHE / "wikidata.json").exists():
        print("Wikidata")
        fetch_wikidata(codes, overrides)
    if refresh or not (CACHE / "wikipedia.json").exists():
        print("Wikipedia")
        fetch_wikipedia()
    print("Done.")


if __name__ == "__main__":
    main()
