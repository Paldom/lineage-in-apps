# What the checker reports, and what to do about each line

Every problem is one line: `CODE where: message`. The script exits 1 when there is
at least one, 0 when there are none, and 2 when it could not run at all.

**Contents:** [Codes](#codes) · [The counts](#the-counts) ·
[The schema export](#the-schema-export) · [Before the UI exists](#before-the-ui-exists) ·
[What it cannot see](#what-it-cannot-see) · [Sources](#sources)

## Codes

| Code | Meaning | Fix |
| --- | --- | --- |
| `E-SHAPE` | A required field is missing, an enum value is unknown, an id is duplicated or not kebab-case. | Correct the entry in the JSON file. |
| `E-TABLE` | An element names a table that `columns.json` does not have. | Add the table from the schema, or correct the name. Never add a table just to silence the line. |
| `E-COLUMN` | An element names a column its table does not have. | Usually a typo or a rename. Read the query the element cites and copy the name from it. |
| `E-INPUT` | An `appCalc` input is not among the columns the element reads. | Add the column to `source`, or correct the input. |
| `E-CODEREF` | A `codeRef` or `queryRef` names a file that is missing or outside the app, or a symbol whose name no longer occurs in that file. | The function was moved or renamed: update the reference, then re-read the formula against the new code. |
| `E-GAP` | A `metric` or `label` column is shown by no element, or a `grain` column is neither shown nor filtered on, and there is no `gap` reason. | Register the element that shows it, or record a reason a reviewer can check. Changing the role is not a fix: do that only when the column really is a key or a load timestamp that was classified wrongly. |
| `E-GAP-STALE` | A column carries a `gap` reason but an element now reads it. | Delete the `gap` field. |
| `E-UNWIRED` | An element is registered, but its id appears nowhere in the source. | Wire the dot, delete the entry, or set `"anchor": false` if it has nothing on the page by design. |
| `E-UNREGISTERED` | Source wires an id that `elements.json` does not have. | Register the element, or correct the id in the component. |
| `E-TAG` | A column tag names a `table.column` that does not exist: in a `data-lineage-col` attribute, or in the constant or prop the attribute takes its value from. | Correct the tag; the highlight it promises does nothing. |
| `E-SCHEMA` | A table or column in `columns.json` is not in the schema export, or a bare table name exists in several schemas of the export. | The schema changed, the registry carries a name that never existed, or the table key needs its schema. |
| `E-WHY` | A column's `why` is not the comment in the export (leading and trailing spaces aside). | Copy the comment again, word for word. `""` when the schema has none, or when the comment was withheld on purpose — then say so in the report. |
| `E-MISSING` | The export has a column that `columns.json` lacks. | Add it with its role; a new displayed column then shows up as `E-GAP` until handled. |

**Notes are not failures.** A line starting with `NOTE` reports a column that the
file cited in `queryRef` never mentions. That usually means the query does not
select it and the element would render nothing; with an ORM that spells columns
differently it can be harmless. Open the cited query for each one and say what
you found. Notes do not change the exit code, and they are skipped for elements
that already carry an `unverified` reason.

Fix the cause, not the line. An unknown column is fixed by reading the query, not
by adding the unknown name to `columns.json`.

**How coverage is decided.** A `metric` or `label` column counts as covered only
when an element with something on the page lists it under `columns`. Being
filtered or ordered on does not show a number to anyone, and neither does an
element marked `"anchor": false`. A `grain` column is also covered by appearing in
`params`: a region picker is how a user meets `region_name`.

## The counts

After the problems the script prints numbers computed from the files: elements,
elements per page, pages (the `"*"` wildcard is not a page), tables, columns,
displayed columns, recorded gaps, and the ids of unverified and table-less
elements. Use these whenever a document or a status update needs a number. With
`--json` the same values come as one object for other tools.

`recorded_gaps` and `unverified_elements` are not failures. They are the honest
part of the registry, and a reviewer should read them.

## The schema export

Without `--schema` the script checks the registry against itself and the source,
and prints `schema: NOT CHECKED`. Names and comments are only verified against a
CSV export with a header row:

```text
table_schema,table_name,column_name,comment
```

`table_name` and `column_name` are required; the other two are optional. With a
`comment` column, `why` is compared to it exactly.

**PostgreSQL.** Read the system catalogs: `information_schema.columns` has no
comment column and does not list materialized views at all. Replace `<schema>`
before running:

```sql
\copy (SELECT n.nspname AS table_schema, c.relname AS table_name, a.attname AS column_name, col_description(c.oid, a.attnum) AS comment FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_attribute a ON a.attrelid = c.oid WHERE n.nspname = '<schema>' AND c.relkind IN ('r', 'v', 'm', 'p', 'f') AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1, 2, a.attnum) TO 'schema-export.csv' WITH (FORMAT csv, HEADER)
```

**Databricks SQL / Unity Catalog.** The comment is a column of the view:

```sql
SELECT table_schema, table_name, column_name, comment
FROM system.information_schema.columns
WHERE table_catalog = '<catalog>' AND table_schema = '<schema>'
ORDER BY 1, 2, ordinal_position;
```

Download the result as CSV. Rows are limited to objects the querying user may see.

Rules for the export:

- The person with database access runs it; the check never connects to anything.
  Substitute the app's real catalog and schema: a wrong one gives an empty file,
  and an empty file stops the check.
- Commit the export only if table names and column comments may live in the
  repository. Otherwise hand the file to the build by whatever private route the
  project already uses, and pass its path.
- If the environment appends a suffix to table names, pass `--strip-suffix _dev`
  rather than putting physical names in the registry.
- An export that is missing or has no rows stops the check with exit code 2. It is
  never treated as "nothing to compare".
- Tables the registry never mentions are not looked at: the export may hold the
  whole schema. A serving table nobody registered is invisible to this check.
- When two schemas in the export have a table of the same name, the registry key
  must be `schema.table`; the bare name is reported instead of being guessed.
- Comments on a view's columns are separate from the comments on the table under
  it. Export the object the app actually queries.

## Before the UI exists

`--skip-wiring` leaves out the comparison of ids and column tags with the source.
Use it on a registry that was just written, when no dot is wired yet and every
element would otherwise be reported as `E-UNWIRED`. The summary then says
`wiring: NOT CHECKED`. Drop the flag as soon as the first element is wired.

## What it cannot see

- **Widgets nobody registered.** A tile with no registry entry and no dot leaves
  no trace for the check to find. Completeness of the element list is a review
  question, page by page.
- **Ids built at runtime.** Wiring is detected from string literals. An id passed
  through a constant is found because the literal still exists somewhere; an id
  concatenated from parts is not.
- **Tags more than one step from the attribute.** A tag written in the attribute
  is always read. When the attribute takes a name instead — `{COL.net}`,
  `{column.col}`, `{lineageCol}` — the check reads the dotted strings assigned to
  that name (`net: "…"`, `lineageCol="…"`): for a member of a constant, in the
  file that tags with it or declares the constant; for a prop, in every file. A
  tag built from parts, kept in a plain array or returned by a function is not
  seen.
- **Dead code and comments.** A literal in a file nobody renders, or in a comment,
  still counts as wired. Test, spec and story files are left out of the scan.
- **Whether a query really selects a column.** `queryRef` is checked for
  existence, not parsed. A route reference (`GET /orders`) is accepted on its
  form alone.
- **Correctness of a formula.** `codeRef` proves the name still occurs in the
  file — in a comment too — not that the written formula matches the code.
- **The database itself.** Only the export is compared; a stale export hides
  schema changes. The summary prints the export's path and modification date.

These are limits to state when reporting a clean result.

## Sources

- PostgreSQL `information_schema.columns` — <https://www.postgresql.org/docs/current/infoschema-columns.html>
- PostgreSQL comment functions — <https://www.postgresql.org/docs/current/functions-info.html>
- Databricks `information_schema.columns` — <https://docs.databricks.com/aws/en/sql/language-manual/information-schema/columns>
- PostgreSQL system catalogs (`pg_class.relkind`, `pg_attribute`) — <https://www.postgresql.org/docs/current/catalog-pg-class.html>
- The PostgreSQL query was run against PostgreSQL 14 to confirm its output:
  quoted identifiers, comments containing commas and quotes, and a materialized
  view that `information_schema.columns` did not return.
