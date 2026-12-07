---
name: lineage-registry
description: Writes, updates and checks a data app's lineage registry - JSON mapping each KPI tile, chart, table and filter to the serving columns it reads - with a bundled drift check. Use when asked to map, register or update which columns feed a widget, set a table's tier, or to check, audit or lint registry coverage or gate a build on registry drift. Not for the lineage UI or the upstream document.
---

# lineage-registry

Maintains the two data files that say where every number in a data app comes
from, and checks them: `elements.json` (UI element → serving columns, plus what
the app still computes) and `columns.json` (serving column → role, comment,
tier). Catalog lineage ends at the serving table; this registry is the only
record of the hop from table to screen. Nobody notices when it drifts, so every
change ends with the bundled check, and every number quoted comes from it.

## When to use

- Creating the registry, or adding, changing or removing an element or table.
- A table moved, was renamed, or went from seeded to pipeline-fed.
- "Is our lineage complete?", before a merge, after a rename, when a document
  quotes how much is covered, or when the check should gate the build.

## When NOT to use

- Building the toggle, popover or schema browser → `lineage-data-mode`.
- Tracing serving columns back to source systems → `lineage-document`.
- Row-level questions ("which records are behind this figure"). The registry
  answers which column, never which rows. Say so instead of stretching it.

**Pick the part that was asked for.** A request to check, audit, lint or report
coverage gets "Check the registry" only: create nothing, edit nothing. Write
entries only when asked to create, add, change, remove, rename or set a tier,
and then touch the entries the request names plus the table metadata and gaps
they affect. Report unrelated findings; do not fix them unasked.

## Write or update entries

1. **Locate, then create only if absent.** Search the repo for `elements.json`
   and `columns.json`; use the pair the app imports. If there is none, create
   `{"version": 1, "elements": []}` and `{"version": 1, "tables": {}}` beside the
   app's shared data modules (`lib/lineage/`), never under `public/` or
   `static/`. In a TypeScript app with no loader yet, copy
   `${CLAUDE_SKILL_DIR}/assets/registry.ts` next to them. Read
   `${CLAUDE_SKILL_DIR}/references/registry-contract.md` before a first entry or
   any field you have not written before.
2. **List the placements** in scope: each KPI tile, chart, table, filter and
   freshness label on a route is one element with a stable kebab-case `id`; a
   component on three routes is three ids. Rename an id only when asked: links
   and anchors use it.
3. **Trace each element through the code, not from memory:** component → data
   call → SQL or route handler. Then write `source`, one object per table:
   - `table`: schema-qualified, as the schema source spells it;
   - `columns`: the table's own columns whose values reach the screen. Never an
     alias: for `SUM(amount) AS total` the column is `amount`. `[]` for a row
     count or a filter control;
   - `params`: columns that shape the result without being shown (`WHERE`,
     `JOIN … ON`, `ORDER BY`, undisplayed `GROUP BY`);
   - `queryRef`: `path#symbol`, or `METHOD /route`.
4. **Record what the app computes.** An expression in the app's own SQL, or
   arithmetic, re-aggregation or a threshold in code, gets an `appCalc`: the
   formula in the code's terms, its input columns, and `codeRef` as
   `path#symbol`. One per computed value: a table with two derived columns takes
   a list of two, each with its `label`. Open the code first. The element keeps
   its table source.
5. **Name what has no table at all.** Fixture or illustrative values are
   `"source": "mock"`; values that come entirely from configuration are
   `"source": "app-config"`.
6. **Fill `columns.json` from the schema, not from the query:** every column of
   each referenced table, not only the ones in use. Sources and export queries
   are in `${CLAUDE_SKILL_DIR}/references/schema-sources.md`. Per column: `role`,
   and `why` copied word for word from the column comment (`""` if none; also
   `""`, and say so, if the comment holds a credential, example value or personal
   data). Per table: `tier`, decided by who writes its rows. A table in no
   schema source gets no invented columns: mark the element `unverified`.
7. **Record gap reasons.** A `metric` or `label` column no element shows, and a
   `grain` column no element shows or filters on, gets a `gap` reason. Do not
   add elements or change roles to make a gap go away.
8. **Run the check** (next section) and report from its output.

What cannot be read is kept and marked, never dropped or filled in: for a
`SELECT *` query or a table in no schema source, list only what the code
demonstrably reads and set
`"unverified": "<what is missing> — proof: <query or file that settles it>"`.

**Renames and moves.** A name lives in the `table`, `columns`, `params` and
`appCalc.inputs` fields of `elements.json`, the keys of `columns.json`, and
existing `data-lineage-col="table.column"` attributes in components. Change them
in one edit. Change `tier` only when who writes the rows changed. Leave ids,
migrations, SQL history and prose alone.

## Check the registry

1. **Run it from the app root:**
   ```bash
   python3 "${CLAUDE_SKILL_DIR}/scripts/check_lineage.py"
   ```
   One `CODE where: message` line per problem, then counts, then `OK` or `FAIL`.
   Flags: `--schema <csv>` compares names and comments with an export of the
   serving schema (`--strip-suffix _dev` if its table names carry an environment
   suffix); `--elements`, `--columns`, `--src DIR` for other layouts; `--json`.
   Pass `--skip-wiring` only while the app has no lineage UI at all; never add
   dots or `"anchor": false` to quiet wiring lines — that UI belongs to
   `lineage-data-mode`. Never connect to a database: without an export, say that
   names and comments were not verified and hand over the export query.
2. **Read every line by its code** in
   `${CLAUDE_SKILL_DIR}/references/checks.md`, and open the query or function it
   points at. `NOTE` lines do not fail the check, but each names a column its
   cited query may not read: open that query and report what you find.
3. **Report first; change files only if asked.** Fix when the user asked for
   that, then re-run until exit code 0 or until what remains needs their
   decision. Exit code 2 means the check could not run: stop and report it.
4. **To gate the build,** when asked: run `--self-test` first; copy the script
   into the project's `scripts/`; add one line to the check command the project
   already runs, with the app's real paths and the `--schema` file if schema
   drift is in scope. No existing check command → say so and leave CI alone.

## Output

- Valid `elements.json` and `columns.json`. Say that names match the schema
  only if `--schema` was used; otherwise that they were not verified.
- The check's result: problems (fixed / left for the user), the script's count
  lines quoted as printed, whether wiring and schema were checked and against
  which file, the recorded gaps and the unverified entries.

## Gotchas

- **Status and the reverse direction are derived, never typed.** A status typed
  per element kept calling seeded data live after the table moved; two hand-kept
  registries contradicted each other.
- **A tier comes from who writes the rows, not the table's name.** `live`,
  `seeded` and `app-written` are never values of `source`.
- **Never silence a line by weakening the registry:** an unknown column added
  without finding it in the schema, a `gap` reason that says nothing, a role
  changed to dodge coverage.
- **`OK` is not "merge it".** The script cannot read a query or judge a formula.
  Say what it cannot see when reporting a clean result.
- **Do not copy counts into committed prose.** A design document said 38
  elements when the code had 31; a "zero gaps" claim hid about 35.
- **The registry ships to the browser.** No credentials, example values or
  personal data in any string. Who may see it is decided in `lineage-data-mode`.
- **Mock data must say so.** A real-looking table name over fixture values makes
  an unapproved number look authoritative.

## Files

- `references/registry-contract.md` — every field, roles, tiers, what is
  derived. Read before a first entry.
- `references/schema-sources.md` — where to read columns and comments, export
  queries, what catalog lineage does not cover. Read at step 6.
- `references/checks.md` — every code with its fix, the counts, the checker's
  blind spots. Read when a check prints a problem.
- `scripts/check_lineage.py` — the checker: standard library only, reads files,
  writes nothing.
- `assets/registry.ts` — typed loader with the derived helpers. Copy at step 1.
