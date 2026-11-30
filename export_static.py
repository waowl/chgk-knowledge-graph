#!/usr/bin/env python3
"""Export the CHGK SQLite index as browser-readable JSON shards."""

import json
import shutil
import sqlite3
from collections import defaultdict
from pathlib import Path


ROOT = Path(__file__).resolve().parent
DATABASE = ROOT.parent / "knowledge_graph" / "data" / "facts.sqlite3"
DATA = ROOT / "data"

DOMAIN_SLUGS = {
    "История": "history",
    "Наука": "science",
    "Искусство": "art",
    "География": "geography",
    "Спорт": "sport",
    "Технологии": "technology",
    "Общество и культура": "culture",
    "Общее знание": "general",
}


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def main():
    if not DATABASE.exists():
        raise SystemExit("Build knowledge_graph/data/facts.sqlite3 first.")
    if DATA.exists():
        shutil.rmtree(DATA)
    DATA.mkdir()

    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    rows = connection.execute(
        "SELECT id, split, domain, fact_year, question, answer, explanation, source_urls, strata, text_only "
        "FROM facts ORDER BY domain, fact_year IS NULL, fact_year, substr(id, 4, 2), id"
    )

    groups = defaultdict(lambda: {"count": 0, "chunks": []})
    lookups = defaultdict(dict)
    current_key, records = None, []
    total = 0

    def flush():
        nonlocal records
        if not records:
            return
        domain_slug, year_slug, prefix = current_key
        relative_path = f"facts/{domain_slug}/{year_slug}/{prefix}.json"
        write_json(DATA / relative_path, records)
        group = groups[(domain_slug, year_slug)]
        group["chunks"].append(relative_path)
        group["count"] += len(records)
        records = []

    for row in rows:
        domain_slug = DOMAIN_SLUGS[row["domain"]]
        year_label = str(row["fact_year"]) if row["fact_year"] else "Не указан"
        year_slug = str(row["fact_year"]) if row["fact_year"] else "unknown"
        prefix = row["id"][3:5]
        key = (domain_slug, year_slug, prefix)
        if current_key is not None and key != current_key:
            flush()
        current_key = key
        relative_path = f"facts/{domain_slug}/{year_slug}/{prefix}.json"
        record = {
            "id": row["id"], "split": row["split"], "domain": row["domain"], "year": year_label,
            "question": row["question"], "answer": row["answer"], "explanation": row["explanation"],
            "source_urls": json.loads(row["source_urls"]), "strata": json.loads(row["strata"]), "text_only": bool(row["text_only"]),
        }
        records.append(record)
        lookups[prefix][row["id"]] = relative_path
        total += 1
    flush()
    connection.close()

    for prefix, values in lookups.items():
        write_json(DATA / "lookup" / f"{prefix}.json", values)

    manifest_groups = []
    for (domain_slug, year_slug), value in groups.items():
        manifest_groups.append({
            "domain": next(name for name, slug in DOMAIN_SLUGS.items() if slug == domain_slug),
            "domain_slug": domain_slug,
            "year": "Не указан" if year_slug == "unknown" else year_slug,
            "year_slug": year_slug,
            **value,
        })
    domains = []
    for name, slug in DOMAIN_SLUGS.items():
        count = sum(item["count"] for item in manifest_groups if item["domain_slug"] == slug)
        if count:
            domains.append({"name": name, "slug": slug, "count": count})
    write_json(DATA / "manifest.json", {
        "fact_count": total,
        "domains": domains,
        "groups": manifest_groups,
        "methodology": "Области определены эвристически по тексту вопроса, ответа и пояснения. Год извлечён только из явно указанного четырёхзначного года; иначе стоит «Не указан».",
    })
    print(f"Exported {total} facts to {DATA}")


if __name__ == "__main__":
    main()
