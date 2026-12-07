#!/usr/bin/env python3
"""Check a data app's lineage registry against itself, the source and the schema.

Reads `elements.json` and `columns.json`, scans the app's source for wired ids
and column tags, and optionally compares with a CSV export of the serving
schema. Prints one line per problem (`CODE where: message`), then counts
generated from the files. Standard library only; reads files, changes nothing.

    python3 check_lineage.py                         # run from the app root
    python3 check_lineage.py --schema db/export.csv  # also check names and comments
    python3 check_lineage.py --skip-wiring           # registry only: before any UI is wired
    python3 check_lineage.py --json                  # machine-readable result
    python3 check_lineage.py --self-test             # prove the checker itself

Exit codes: 0 = no problems, 1 = problems found, 2 = the check could not run.
"""

from __future__ import annotations

import argparse
import csv
import datetime
import json
import os
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

DISPLAYED = {"metric", "label", "grain"}
ROLES = DISPLAYED | {"key", "provenance"}
TIERS = {"live", "seeded", "app-written"}
NO_TABLE = {"mock", "app-config"}
ID_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
ROUTE_RE = re.compile(r"^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) /\S*$")
SOURCE_DIRS = ("app", "src", "components", "pages", "lib")
SOURCE_SUFFIXES = {
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".vue",
    ".svelte",
    ".astro",
    ".html",
    ".mdx",
}
SKIP_DIRS = {
    "node_modules",
    ".next",
    ".git",
    "dist",
    "build",
    "out",
    "coverage",
    ".turbo",
    "__tests__",
}
# Tests and stories mention ids without rendering them for a user.
NOT_APP_RE = re.compile(r"\.(test|spec|stories)\.[a-z]+$")
QUOTE = "[\"'`]"
# Where an id is wired: the bundled component, its prop on a tile, or the raw attribute.
# ponytail: literal ids only — an id built at runtime is invisible here; the dot's
# dev-time console warning covers that case.
WIRED_RES = (
    re.compile(rf"<LineageDot\b[^>]*?\bid\s*=\s*\{{?\s*{QUOTE}([^\"'`]+){QUOTE}"),
    re.compile(rf"\blineageId\s*[=:]\s*\{{?\s*{QUOTE}([^\"'`]+){QUOTE}"),
    re.compile(rf"\bdata-lineage-anchor\s*=\s*\{{?\s*{QUOTE}([^\"'`]+){QUOTE}"),
)
LITERAL_ID_RE = re.compile(r"[\w.:-]+")
TAG_RE = re.compile(rf"\bdata-lineage-col\s*=\s*\{{?\s*{QUOTE}([^\"'`]+){QUOTE}")
# The attribute fed from a name instead of a string: {COL.net}, {column.col}, {lineageCol}.
TAG_EXPR_RE = re.compile(
    r"\bdata-lineage-col\s*=\s*\{\s*([A-Za-z_$][\w$]*(?:\??\.[A-Za-z_$][\w$]*)*)\s*\}"
)
# What a tag looks like when it is not in the attribute: dotted names, nothing else.
TAG_SHAPE_RE = re.compile(r"[A-Za-z_][\w-]*(?:\.[A-Za-z_][\w-]*)+")


class CannotRun(Exception):
    """The inputs are missing or unreadable: no verdict is possible."""


def load_json(path: Path) -> dict:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except OSError as exc:
        raise CannotRun(f"cannot read {path}: {exc}") from exc
    except ValueError as exc:
        raise CannotRun(f"{path} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise CannotRun(f"{path} must hold a JSON object")
    return data


def find_registry(root: Path, name: str) -> Path:
    for rel in (
        f"lib/lineage/{name}",
        f"src/lib/lineage/{name}",
        f"src/lineage/{name}",
        f"lineage/{name}",
    ):
        if (root / rel).is_file():
            return root / rel
    hits = [
        p
        for p in root.rglob(f"lineage/{name}")
        if not SKIP_DIRS.intersection(p.relative_to(root).parts)
    ]
    if len(hits) == 1:
        return hits[0]
    raise CannotRun(f"no single lineage/{name} under {root} — pass --{name.split('.')[0]} PATH")


def display(path: Path, root: Path) -> str:
    """The path relative to the app root when it is inside it, absolute otherwise."""
    try:
        return path.relative_to(root).as_posix()
    except ValueError:
        return str(path)


def str_list(value) -> list[str] | None:
    """`value` when it is a list of strings, None for anything else."""
    return value if isinstance(value, list) and all(isinstance(x, str) for x in value) else None


def read_sources(root: Path, dirs: list[str], skip: set[Path]) -> tuple[dict[str, str], int]:
    """(relative path -> text, files that could not be read) under the given directories.

    Directory names are pruned relative to the scan root, never the absolute
    path: a checkout that lives under `/build/` must still be scanned.
    """
    out: dict[str, str] = {}
    unreadable = 0
    for d in dirs:
        base = root / d
        if not base.is_dir():
            continue
        for folder, subdirs, files in os.walk(base):
            subdirs[:] = sorted(s for s in subdirs if s not in SKIP_DIRS)
            for name in sorted(files):
                path = Path(folder) / name
                if (
                    path.suffix not in SOURCE_SUFFIXES
                    or NOT_APP_RE.search(name)
                    or path.resolve() in skip
                ):
                    continue
                try:
                    if path.stat().st_size >= 1_000_000:
                        raise OSError("too large")
                    out[path.relative_to(root).as_posix()] = path.read_text(encoding="utf-8")
                except (OSError, UnicodeDecodeError):
                    unreadable += 1
    return out, unreadable


def read_schema(path: Path, strip_suffix: str) -> dict:
    """The export as {"tables": name -> column -> comment, "ambiguous": name -> schemas}.

    A table is reachable as `schema.table`, and by its bare name only when a
    single schema in the file has it: merging two schemas' `orders` would compare
    one table with the other's columns. Comments are None when the export has no
    comment column. A missing or empty export is an error, never "nothing to
    check" — that is how a broken export passes a gate.
    """
    try:
        with path.open(newline="", encoding="utf-8-sig") as fh:
            rows = list(csv.DictReader(fh))
        modified = datetime.date.fromtimestamp(path.stat().st_mtime).isoformat()
    except OSError as exc:
        raise CannotRun(f"cannot read schema export {path}: {exc}") from exc
    if not rows:
        raise CannotRun(f"schema export {path} has no rows")
    header = {k.lower(): k for k in rows[0] if k}
    if "table_name" not in header or "column_name" not in header:
        raise CannotRun(f"schema export {path} needs table_name and column_name columns")
    qualified: dict[tuple[str, str], dict[str, str | None]] = {}
    for row in rows:
        table = (row[header["table_name"]] or "").strip()
        if strip_suffix and table.endswith(strip_suffix):
            table = table[: -len(strip_suffix)]
        column = (row[header["column_name"]] or "").strip()
        comment = (row[header["comment"]] or "").strip() if "comment" in header else None
        schema = (row[header["table_schema"]] or "").strip() if "table_schema" in header else ""
        qualified.setdefault((schema, table), {})[column] = comment
    tables: dict[str, dict[str, str | None]] = {}
    owners: dict[str, set[str]] = {}
    for schema, table in qualified:
        owners.setdefault(table, set()).add(schema)
        if schema:
            tables[f"{schema}.{table}"] = qualified[(schema, table)]
    ambiguous = {t: sorted(s) for t, s in owners.items() if len(s) > 1}
    for table, schemas in owners.items():
        if len(schemas) == 1:
            tables.setdefault(table, qualified[(next(iter(schemas)), table)])
    return {"tables": tables, "ambiguous": ambiguous, "file": str(path), "modified": modified}


def ref_problem(root: Path, ref: str) -> str:
    """Why a `path#symbol` reference does not hold, or "".

    A route reference (`GET /orders`) is accepted on its form alone: routes are
    not resolved. A symbol is found by name, so a mention in a comment counts.
    """
    if "#" not in ref:
        return "" if ROUTE_RE.match(ref) else "is neither path#symbol nor METHOD /route"
    rel, symbol = ref.split("#", 1)
    if not symbol.strip():
        return "has no symbol after #"
    path = (root / rel).resolve()
    # The registry is input: a reference must not make the check read outside the app.
    if Path(rel).is_absolute() or (root != path and root not in path.parents):
        return f"{rel} points outside the app root"
    if not path.is_file():
        return f"file {rel} does not exist"
    try:
        text = path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return f"file {rel} cannot be read"
    if not re.search(rf"(?<![\w$]){re.escape(symbol)}(?![\w$])", text):
        return f"{symbol} is not in {rel}"
    return ""


def check(
    root: Path,
    elements_doc: dict,
    columns_doc: dict,
    sources: dict[str, str],
    schema,
    wiring: bool = True,
) -> tuple[list[str], dict]:
    problems: list[str] = []
    notes: list[str] = []

    def bad(code: str, where: str, message: str) -> None:
        problems.append(f"{code} {where}: {message}")

    elements = elements_doc.get("elements")
    tables = columns_doc.get("tables")
    if not isinstance(elements, list):
        raise CannotRun('elements.json needs an "elements" list')
    if not isinstance(tables, dict):
        raise CannotRun('columns.json needs a "tables" object')

    # --- columns.json: shape ---
    for tname, table in tables.items():
        if not isinstance(table, dict) or not isinstance(table.get("columns"), dict):
            bad("E-SHAPE", tname, 'table needs "tier" and a "columns" object')
            tables[tname] = {"tier": None, "columns": {}}
            continue
        if table.get("tier") not in TIERS:
            bad("E-SHAPE", tname, f"tier {table.get('tier')!r} is not one of {sorted(TIERS)}")
        for cname, col in list(table["columns"].items()):
            where = f"{tname}.{cname}"
            if not isinstance(col, dict) or col.get("role") not in ROLES:
                bad("E-SHAPE", where, f"role must be one of {sorted(ROLES)}")
                table["columns"][cname] = col if isinstance(col, dict) else {}
            elif not isinstance(col.get("why"), str):
                bad("E-SHAPE", where, '"why" must be a string ("" when the schema has no comment)')
            if (
                isinstance(col, dict)
                and "gap" in col
                and not (isinstance(col["gap"], str) and col["gap"].strip())
            ):
                bad("E-SHAPE", where, '"gap" must be a reason in words, or be left out')

    # --- elements.json: shape and references into columns.json ---
    # shown: the column's value reaches the screen. used: it filters, groups or orders
    # a query, or belongs to an element with nothing on the page.
    shown: dict[tuple[str, str], list[str]] = {}
    used: dict[tuple[str, str], list[str]] = {}
    ids = Counter(e["id"] for e in elements if isinstance(e, dict) and isinstance(e.get("id"), str))
    for index, el in enumerate(elements):
        if not isinstance(el, dict) or not isinstance(el.get("id"), str):
            bad("E-SHAPE", f"elements[{index}]", "entry needs a string id")
            continue
        eid = el["id"]
        if not ID_RE.match(eid):
            bad("E-SHAPE", eid, "id must be kebab-case")
        if ids[eid] > 1:
            bad("E-SHAPE", eid, "id is used more than once")
        for field in ("page", "label"):
            if not isinstance(el.get(field), str) or not el[field]:
                bad("E-SHAPE", eid, f'"{field}" is required')
        source = el.get("source")
        if isinstance(source, str):
            if source not in NO_TABLE:
                bad(
                    "E-SHAPE",
                    eid,
                    f"source {source!r} must be a list of tables, or one of {sorted(NO_TABLE)}",
                )
            source = []
        elif not isinstance(source, list) or not source:
            bad(
                "E-SHAPE",
                eid,
                'source must be a non-empty list of tables, or "mock" / "app-config"',
            )
            source = []
        listed: set[str] = set()
        for ref in source:
            tname = ref.get("table") if isinstance(ref, dict) else None
            if not isinstance(tname, str):
                bad("E-SHAPE", eid, "each source needs a table")
                continue
            cols, params = str_list(ref.get("columns")), str_list(ref.get("params", []))
            if cols is None or params is None:
                bad("E-SHAPE", eid, f"columns and params of {tname} must be lists of column names")
                continue
            listed.update(cols)
            if tname not in tables:
                bad("E-TABLE", eid, f"table {tname} is not in columns.json")
            else:
                for cname in cols + params:
                    if cname not in tables[tname]["columns"]:
                        bad("E-COLUMN", eid, f"{tname}.{cname} is not in columns.json")
                    elif cname in cols and el.get("anchor") is not False:
                        shown.setdefault((tname, cname), []).append(eid)
                    else:
                        used.setdefault((tname, cname), []).append(eid)
            if "queryRef" in ref:
                why = (
                    ref_problem(root, ref["queryRef"])
                    if isinstance(ref["queryRef"], str)
                    else "is not a string"
                )
                if why:
                    bad("E-CODEREF", eid, f"queryRef {ref['queryRef']}: {why}")
                elif "#" in ref["queryRef"] and not el.get("unverified"):
                    # Not a failure: an ORM may spell the column differently. But a
                    # column the cited file never mentions is usually not selected.
                    rel = ref["queryRef"].split("#", 1)[0]
                    text = (root / rel).read_text(encoding="utf-8")
                    for cname in cols + params:
                        if not re.search(rf"(?<!\w){re.escape(cname)}(?!\w)", text):
                            notes.append(
                                f"NOTE {eid}: {tname}.{cname} is not mentioned in {rel} — check that the cited query reads it"
                            )
        # One calculation, or a list of them: a table with two derived columns has two.
        calcs = el.get("appCalc")
        for calc in calcs if isinstance(calcs, list) else [] if calcs is None else [calcs]:
            inputs = str_list(calc.get("inputs")) if isinstance(calc, dict) else None
            if inputs is None or not all(
                isinstance(calc.get(k), str) for k in ("formula", "codeRef")
            ):
                bad("E-SHAPE", eid, "appCalc needs formula, inputs (a list of columns) and codeRef")
            elif not isinstance(calc.get("label", "" if calcs is calc else None), str):
                bad(
                    "E-SHAPE",
                    eid,
                    "appCalc label must be text, and each calculation in a list needs one",
                )
            else:
                for cname in inputs:
                    if cname not in listed:
                        bad(
                            "E-INPUT",
                            eid,
                            f"appCalc input {cname} is not among the element's source columns",
                        )
                if why := ref_problem(root, calc["codeRef"]):
                    bad("E-CODEREF", eid, f"codeRef {calc['codeRef']}: {why}")

    # --- coverage: every displayed column is shown somewhere, or says why not ---
    # A metric or label must be shown. A grain column is also covered by being
    # filtered on: a region picker is how a user "sees" region_name.
    gaps = 0
    for tname, table in tables.items():
        for cname, col in table["columns"].items():
            key, role = (tname, cname), col.get("role")
            by = shown.get(key) or (used.get(key) if role == "grain" else None)
            has_gap = isinstance(col.get("gap"), str) and bool(col["gap"].strip())
            if has_gap and by:
                bad("E-GAP-STALE", f"{tname}.{cname}", f"has a gap reason but is read by {by[0]}")
            elif has_gap:
                gaps += 1
            elif role in DISPLAYED and not by:
                only = f"; only filtered or ordered on by {used[key][0]}" if used.get(key) else ""
                bad(
                    "E-GAP",
                    f"{tname}.{cname}",
                    f"{role} column is shown by no element and has no gap reason{only}",
                )

    # --- wiring: registry ids against the ids and tags in source ---
    registered = {e["id"] for e in elements if isinstance(e, dict) and isinstance(e.get("id"), str)}
    anchored = [
        e["id"]
        for e in elements
        if isinstance(e, dict) and e.get("id") in registered and e.get("anchor") is not False
    ]
    if wiring and anchored and not sources:
        raise CannotRun(
            "no source file was scanned, so wiring cannot be judged — pass --src DIR, or --skip-wiring"
        )
    corpus = "\n".join(sources.values())
    # A tag is not always a string in the attribute: `data-lineage-col={COL.net}` takes
    # it from a constant, `={lineageCol}` from a prop. Follow it one step back: the
    # dotted strings assigned to the name the attribute reads are tags as well.
    # ponytail: one step, by name. A tag built from parts, kept in a plain array or
    # passed through a function is not seen; references/checks.md says so.
    tag_names = {
        (parts[0], parts[-1], rel)
        for rel, text in sources.items()
        for expr in TAG_EXPR_RE.findall(text)
        for parts in [re.split(r"\??\.", expr)]
    }
    for eid in anchored if wiring else []:
        # The quoted literal anywhere counts, so an id passed through a constant is found.
        if not re.search(rf"{QUOTE}{re.escape(eid)}{QUOTE}", corpus):
            bad("E-UNWIRED", eid, "registered, but the id appears nowhere in the source")
    for rel, text in sources.items():
        for pattern in WIRED_RES:
            for found in pattern.findall(text):
                # A selector template such as `[data-lineage-anchor="${id}"]` is not an id.
                if LITERAL_ID_RE.fullmatch(found) and found not in registered:
                    bad("E-UNREGISTERED", rel, f"wires id {found}, which is not in elements.json")
        tags = [token for value in TAG_RE.findall(text) for token in value.split()]
        # A plain name is a prop and is set wherever the component is used; a member
        # of a constant is read in the file that tags with it or declares the constant.
        names = {
            last
            for root, last, origin in tag_names
            if root in (last, "props")
            or origin == rel
            or re.search(rf"\b(?:const|let|var)\s+{re.escape(root)}\b", text)
        }
        if names:
            assigned = re.compile(
                rf"(?<![\w$.-])(?:{'|'.join(map(re.escape, sorted(names)))})"
                rf"\s*[:=]\s*\{{?\s*({QUOTE})([^\"'`]*)\1"
            )
            for _, value in assigned.findall(text):
                tokens = value.split()
                if tokens and all(TAG_SHAPE_RE.fullmatch(token) for token in tokens):
                    tags += tokens
        for token in dict.fromkeys(tags):
            hit = any(
                token.startswith(f"{t}.") and token[len(t) + 1 :] in tables[t]["columns"]
                for t in tables
            )
            if not hit:
                bad(
                    "E-TAG",
                    rel,
                    f"data-lineage-col {token} is not a table.column in columns.json",
                )

    # --- schema export: names and comments, word for word ---
    if schema is not None:
        for tname, table in tables.items():
            bare = tname.rsplit(".", 1)[-1]
            if tname not in schema["tables"]:
                why = (
                    f"table name is in several schemas of the export ({', '.join(schema['ambiguous'][bare])}) — qualify it"
                    if bare in schema["ambiguous"]
                    else "table is not in the schema export"
                )
                bad("E-SCHEMA", tname, why)
                continue
            exported = schema["tables"][tname]
            for cname, col in table["columns"].items():
                if cname not in exported:
                    bad("E-SCHEMA", f"{tname}.{cname}", "column is not in the schema export")
                elif (
                    exported[cname] is not None
                    and str(col.get("why") or "").strip() != exported[cname]
                ):
                    bad(
                        "E-WHY",
                        f"{tname}.{cname}",
                        '"why" differs from the column comment in the schema export',
                    )
            for cname in exported:
                if cname not in table["columns"]:
                    bad(
                        "E-MISSING",
                        f"{tname}.{cname}",
                        "column is in the schema export but not in columns.json",
                    )

    # --- counts, generated: never type these into a document by hand ---
    valid = [e for e in elements if isinstance(e, dict) and isinstance(e.get("id"), str)]
    pages = Counter(str(e.get("page")) for e in valid)
    all_cols = [c for t in tables.values() for c in t["columns"].values()]
    summary = {
        "elements": len(valid),
        "elements_by_page": dict(sorted(pages.items())),
        "pages": len([p for p in pages if p != "*"]),
        "tables": len(tables),
        "columns": len(all_cols),
        "displayed_columns": sum(1 for c in all_cols if c.get("role") in DISPLAYED),
        "recorded_gaps": gaps,
        "unverified_elements": sorted(e["id"] for e in valid if e.get("unverified")),
        "no_table_elements": sorted(e["id"] for e in valid if isinstance(e.get("source"), str)),
        "schema_checked": schema is not None,
        "schema_file": f"{schema['file']} (modified {schema['modified']})" if schema else None,
        "wiring_checked": wiring,
        "problems": len(problems),
        "notes": notes,
    }
    return problems, summary


def run(args) -> int:
    root = Path(args.root).resolve()
    elements_path = (
        Path(args.elements).resolve() if args.elements else find_registry(root, "elements.json")
    )
    columns_path = (
        Path(args.columns).resolve() if args.columns else find_registry(root, "columns.json")
    )
    dirs = args.src or [d for d in SOURCE_DIRS if (root / d).is_dir()]
    # --skip-wiring: before any UI exists every id would read as unwired. Code
    # references are still resolved against the files either way.
    sources, unreadable = (
        ({}, 0) if args.skip_wiring else read_sources(root, dirs, {elements_path, columns_path})
    )
    schema = read_schema(Path(args.schema), args.strip_suffix) if args.schema else None
    problems, summary = check(
        root,
        load_json(elements_path),
        load_json(columns_path),
        sources,
        schema,
        wiring=not args.skip_wiring,
    )
    summary["source_files"], summary["unreadable_source_files"] = len(sources), unreadable
    if args.json:
        print(json.dumps({"problems": problems, "summary": summary}, indent=2))
        return 1 if problems else 0
    for line in problems + summary["notes"]:
        print(line)
    print(f"-- {display(elements_path, root)} + {display(columns_path, root)}")
    for key, value in summary.items():
        if key != "notes":
            print(f"{key}: {json.dumps(value) if isinstance(value, (dict, list)) else value}")
    if summary["notes"]:
        print(f"notes: {len(summary['notes'])} — not failures; each one needs a look")
    if summary["wiring_checked"]:
        print(
            f"wiring: {len(sources)} file(s) scanned under {', '.join(dirs) or '(nothing)'}; {unreadable} unreadable"
        )
    else:
        print("wiring: NOT CHECKED — ids and column tags were not compared with the source")
    if schema is None:
        print(
            "schema: NOT CHECKED — pass --schema <csv> to compare names and comments with the database"
        )
    print("FAIL" if problems else "OK")
    return 1 if problems else 0


def self_test() -> int:
    """A registry with one of each defect must report each code, and a clean one none."""
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp).resolve()
        (root / "app").mkdir()
        (root / "lib").mkdir()
        (root / "lib" / "calc.ts").write_text("export function ratio() {}\n", encoding="utf-8")
        (root / "app" / "page.tsx").write_text(
            'const TILE = "tile-a"\n<LineageDot id={TILE} />\n<LineageDot id="tile-ghost" />\n'
            'const sel = `[data-lineage-anchor="${CSS.escape(id)}"]`\n'
            '<th data-lineage-col="t.shown t.nope" />\n'
            # a tag that reaches the attribute through a constant or a prop is still a tag,
            # with a table the registry no longer has as well; other dotted strings are not
            'const COL = { ok: "t.shown", stale: "t.renamed", moved: "old_t.shown" }\n'
            "<td data-lineage-col={COL.stale} /><td data-lineage-col={COL.moved} />\n"
            '<Tile title={t("t.title")} sort="t.newest" lineageCol="t.shown" />\n',
            encoding="utf-8",
        )
        (root / "app" / "tile.tsx").write_text(
            "<p data-lineage-col={props.lineageCol} />\n", encoding="utf-8"
        )
        # the prop is set in another file; the same key name without a dotted value is not a tag
        (root / "lib" / "tiles.ts").write_text(
            'export const TILE = { lineageCol: "t.prop_gone", stale: "Out of date" }\n',
            encoding="utf-8",
        )
        # a story mentions an id without rendering it for a user: it must not count as wiring
        (root / "app" / "tile.stories.tsx").write_text(
            '<LineageDot id="tile-b" />\n', encoding="utf-8"
        )
        elements = {
            "elements": [
                {
                    "id": "tile-a",
                    "page": "/",
                    "label": "A",
                    "source": [
                        {
                            "table": "t",
                            "columns": ["shown", "typo"],
                            "params": ["slice", "ordered"],
                            "queryRef": "lib/calc.ts#ratio",
                        }
                    ],
                    "appCalc": [
                        {
                            "label": "X",
                            "formula": "x",
                            "inputs": ["shown"],
                            "codeRef": "lib/calc.ts#gone",
                        },
                        {
                            "label": "Y",
                            "formula": "y",
                            "inputs": ["absent"],
                            "codeRef": "lib/calc.ts#ratio",
                        },
                        {"formula": "z", "inputs": ["shown"], "codeRef": "lib/calc.ts#ratio"},
                    ],
                },
                {
                    "id": "tile-b",
                    "page": "/",
                    "label": "B",
                    "source": [{"table": "missing", "columns": []}],
                },
                {
                    "id": "chrome",
                    "page": "*",
                    "label": "C",
                    "anchor": False,
                    "source": [
                        {"table": "t", "columns": ["offpage"], "queryRef": "../outside.ts#x"}
                    ],
                },
                {
                    "id": "tile-c",
                    "page": "/",
                    "label": "D",
                    "source": [{"table": "t", "columns": "shown"}],
                },
            ]
        }
        columns = {
            "tables": {
                "t": {
                    "tier": "live",
                    "columns": {
                        "shown": {"role": "metric", "why": "old words"},
                        "hidden": {"role": "metric", "why": ""},
                        "slice": {"role": "grain", "why": ""},  # filtered on: covered
                        "ordered": {"role": "metric", "why": ""},  # only ordered on: a gap
                        "offpage": {
                            "role": "label",
                            "why": "",
                        },  # read by an element with no anchor: a gap
                        "excused": {"role": "label", "why": "", "gap": "later"},
                        "blank": {"role": "label", "why": "", "gap": "  "},
                        "pk": {"role": "key", "why": ""},
                    },
                }
            }
        }
        exported = dict.fromkeys(
            ("shown", "hidden", "slice", "ordered", "offpage", "excused", "blank", "extra"), ""
        )
        exported["shown"] = "new words"
        schema = {
            "tables": {"t": exported},
            "ambiguous": {},
            "file": "x.csv",
            "modified": "2026-01-01",
        }
        sources, _ = read_sources(root, ["app", "lib"], set())
        assert "app/tile.stories.tsx" not in sources, sorted(sources)
        problems, summary = check(root, elements, columns, sources, schema)
        codes = Counter(p.split()[0] for p in problems)
        expected = {
            "E-COLUMN": 1,  # t.typo
            "E-TABLE": 1,  # missing
            "E-CODEREF": 2,  # lib/calc.ts#gone (first of two calculations), ../outside.ts#x
            "E-INPUT": 1,  # absent (second calculation)
            "E-GAP": 4,  # hidden, ordered, offpage, blank
            "E-SHAPE": 3,  # blank gap reason, columns given as a string, a list calculation with no label
            "E-UNWIRED": 2,  # tile-b (the story does not count), tile-c
            "E-UNREGISTERED": 1,  # tile-ghost
            "E-TAG": 4,  # t.nope in the attribute; t.renamed, old_t.shown via a constant; t.prop_gone via a prop
            "E-WHY": 1,  # t.shown
            "E-SCHEMA": 1,  # t.pk not in export
            "E-MISSING": 1,  # t.extra
        }
        assert dict(codes) == expected, f"expected {expected}, got {dict(codes)}:\n" + "\n".join(
            problems
        )
        assert (
            summary["elements"] == 4 and summary["pages"] == 1 and summary["recorded_gaps"] == 1
        ), summary
        # tile-a cites lib/calc.ts, which mentions none of its four columns: notes, not failures
        assert len(summary["notes"]) == 4, summary["notes"]
        assert all(note.startswith("NOTE tile-a") for note in summary["notes"]), summary["notes"]

        # two schemas with the same table name: the bare name must not resolve
        export = root / "export.csv"
        export.write_text(
            "table_schema,table_name,column_name\na,t,x\nb,t,y\nc,u_dev,z\n", encoding="utf-8"
        )
        parsed = read_schema(export, "_dev")
        assert "t" not in parsed["tables"] and parsed["ambiguous"] == {"t": ["a", "b"]}, parsed
        assert "a.t" in parsed["tables"] and parsed["tables"]["u"] == {"z": None}, parsed

        clean_elements = {
            "elements": [
                {
                    "id": "tile-a",
                    "page": "/",
                    "label": "A",
                    "source": [{"table": "t", "columns": ["shown"]}],
                }
            ]
        }
        clean_columns = {
            "tables": {"t": {"tier": "live", "columns": {"shown": {"role": "metric", "why": "w"}}}}
        }
        (root / "app" / "page.tsx").write_text(
            'const TILE = "tile-a"\n<LineageDot id={TILE} />\n', encoding="utf-8"
        )
        # the prop that app/tile.tsx tags with now carries a column that exists
        (root / "lib" / "tiles.ts").write_text(
            'export const TILE = { lineageCol: "t.shown" }\n', encoding="utf-8"
        )
        sources, _ = read_sources(root, ["app", "lib"], set())
        problems, _ = check(root, clean_elements, clean_columns, sources, None)
        assert problems == [], problems
        try:
            check(root, clean_elements, clean_columns, {}, None)
        except CannotRun:
            pass
        else:
            raise AssertionError(
                "an empty scan must stop the check, not report every id as unwired"
            )
    print("self-test OK")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--root", default=".", help="app root (default: current directory)")
    parser.add_argument("--elements", help="path to elements.json (default: found under the root)")
    parser.add_argument("--columns", help="path to columns.json (default: found under the root)")
    parser.add_argument(
        "--src",
        action="append",
        help="source directory to scan, repeatable (default: app src components pages lib)",
    )
    parser.add_argument(
        "--schema",
        help="CSV export with table_name, column_name and optionally table_schema, comment",
    )
    parser.add_argument(
        "--strip-suffix",
        default="",
        help="environment suffix to drop from table names in the export, e.g. _dev",
    )
    parser.add_argument(
        "--skip-wiring",
        action="store_true",
        help="do not compare ids and column tags with the source (use before any UI is wired)",
    )
    parser.add_argument(
        "--json", action="store_true", help="print one JSON object instead of lines"
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="run the checker against a built-in registry and exit",
    )
    args = parser.parse_args()
    try:
        return self_test() if args.self_test else run(args)
    except CannotRun as exc:
        print(f"CANNOT RUN: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
