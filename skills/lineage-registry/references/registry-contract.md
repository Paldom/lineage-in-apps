# The lineage registry contract

Two JSON files hold every lineage fact the app knows. Components, checks and
documents read them; nothing else is a source of lineage text.

**Contents:** [elements.json](#elementsjson) · [columns.json](#columnsjson) ·
[What is derived, never typed](#what-is-derived-never-typed) ·
[Choosing a role](#choosing-a-role) · [Choosing a tier](#choosing-a-tier) ·
[Markers for what is not known](#markers-for-what-is-not-known) ·
[Mapping to OpenLineage](#mapping-to-openlineage) · [Sources](#sources)

## elements.json

The UI → data direction. One entry per **placement**: a KPI tile, a chart, a
table, a filter, a freshness label. The same component mounted on three routes is
three entries with three ids.

```json
{
  "version": 1,
  "elements": [
    {
      "id": "kpi-breach-rate",
      "page": "/queues",
      "label": "SLA breach rate",
      "source": [
        {
          "table": "serving.v_ticket_backlog",
          "columns": ["breached_tickets", "open_tickets"],
          "params": ["queue_name", "snapshot_date"],
          "queryRef": "lib/queries.ts#getBacklog"
        }
      ],
      "appCalc": {
        "formula": "breached_tickets / open_tickets * 100, null when open_tickets is 0",
        "inputs": ["breached_tickets", "open_tickets"],
        "codeRef": "lib/sla.ts#breachRate"
      },
      "note": "Counts tickets, not customers: one customer can hold several."
    },
    { "id": "chart-staffing-plan", "page": "/queues", "label": "Staffing plan", "source": "mock" }
  ]
}
```

| Field | Required | Rule |
| --- | --- | --- |
| `id` | yes | kebab-case, unique, stable. It is the join key between this file, the DOM anchor and the URL — renaming one breaks shared links. |
| `page` | yes | The route the placement lives on. `"*"` for chrome present on every page. |
| `label` | yes | The element's accessible name: the words the user reads on screen, or its `aria-label` when it has no visible text. Not the component name. |
| `source` | yes | A list of table references, or the string `"mock"` (hard-coded or illustrative values) or `"app-config"` (constants and thresholds in code). |
| `source[].table` | yes | Schema-qualified logical name as the schema source spells it. No environment suffix, no alias. One object per table. |
| `source[].columns` | yes | The table's own columns whose values reach the screen, directly or as an input of `appCalc`. A select alias is not a column. `[]` when no column value is shown: a row count (`COUNT(*)`) or a filter control, whose column goes under `params`. |
| `source[].params` | no | Columns that shape the result without being shown: `WHERE`, `JOIN … ON`, `HAVING`, `ORDER BY`, and `GROUP BY` columns that are not displayed. |
| `source[].queryRef` | no | Where the query lives: `path#symbol` for code, `METHOD /route` for an API endpoint. |
| `appCalc` | no | Present when the app changes the value after it leaves the serving table: an expression in the app's own SQL (aggregate, arithmetic, `CASE`), or arithmetic, re-aggregation, meaning-changing rounding or a threshold in code. `codeRef` is `path#symbol` of that query or function; `inputs` are columns listed in `source`. One object per computed value: an element that shows several — a table with two derived columns — takes a list, each object with a `label` (see below). |
| `unverified` | no | What is not proven about this entry and the query or file that would prove it. Shown to users as a caveat. |
| `note` | no | A caveat a reader needs: a lag, a grain, a known double count. Plain text. |
| `anchor` | no | `false` when the element is listed in the reverse lookup but has nothing on the page to scroll to (a filter applied in routing, hidden chrome). |

An element with several computed values cites each one. A formula that describes
two functions under one `codeRef` leaves the second unchecked:

```json
"appCalc": [
  {
    "label": "Reopen rate",
    "formula": "reopened_tickets / closed_tickets * 100, null when closed_tickets is 0",
    "inputs": ["reopened_tickets", "closed_tickets"],
    "codeRef": "lib/sla.ts#reopenRate"
  },
  {
    "label": "Hours over target",
    "formula": "max(0, hours between target_at and resolved_at), null while resolved_at is null",
    "inputs": ["target_at", "resolved_at"],
    "codeRef": "lib/sla.ts#hoursOverTarget"
  }
]
```

`label` is the header or caption the user reads for that value. It is optional on
a single calculation and required on each member of a list.

## columns.json

The dictionary of serving tables. One entry per column, grouped by table.

```json
{
  "version": 1,
  "tables": {
    "serving.v_ticket_backlog": {
      "tier": "live",
      "upstream": "https://catalog.example.com/lineage/serving.v_ticket_backlog",
      "columns": {
        "ticket_key": { "role": "key", "why": "Surrogate key written by the sync" },
        "snapshot_date": { "role": "grain", "why": "Day the backlog was counted" },
        "queue_name": { "role": "grain", "why": "Support queue the ticket sits in" },
        "open_tickets": { "role": "metric", "why": "Tickets not yet resolved at snapshot time" },
        "breached_tickets": { "role": "metric", "why": "Open tickets past their response target" },
        "median_wait_minutes": { "role": "metric", "why": "", "gap": "No tile yet; planned for the wait-time card" },
        "load_ts": { "role": "provenance", "why": "When the sync wrote the row" }
      }
    }
  }
}
```

| Field | Required | Rule |
| --- | --- | --- |
| `tier` | yes | `live`, `seeded` or `app-written`. One value per table. See [Choosing a tier](#choosing-a-tier). |
| `upstream` | no | Where the story continues above the serving table: an `https://` link into the catalog's lineage view, or an app-relative path to the lineage document. |
| `columns.<name>.role` | yes | `metric`, `label`, `grain`, `key` or `provenance`. |
| `columns.<name>.why` | yes | The column comment from the schema, word for word. `""` when the schema has none. Never a sentence written to fill the field. |
| `columns.<name>.gap` | no | Why a displayed column is shown by no element. Without it, such a column is an error. |

## What is derived, never typed

Four things are computed from the two files. Typing any of them by hand creates a
second copy that drifts.

- **The reverse direction.** A column is read by every element whose `source`
  lists it under `columns` (shown) or `params` (filtered on) for that table.
  There is no element list inside `columns.json`.
- **Coverage.** A `metric` or `label` column is covered when an element that has
  something on the page lists it under `columns`. A `grain` column is also covered
  by appearing in `params`. Everything else that is displayed needs a `gap`.
- **An element's status.** `"mock"` and `"app-config"` are their own status. For
  table sources it is the tier of the table, and the worst wins when an element
  reads several: `unknown`, then `seeded`, then `app-written`, then `live`. A
  table missing from `columns.json` is `unknown`. A tier is never written as a
  `source` value.
- **Counts.** Elements per page, columns per table, displayed columns, gaps. Print
  them from the files whenever a document needs them.

`assets/registry.ts` implements the first three for a TypeScript app. A column an
element only filters by still counts as read by it; `columnUse` tells the two
apart so a UI can label the difference.

## Choosing a role

| Role | The column is | Needs an element? |
| --- | --- | --- |
| `metric` | a value a user reads as a number or state | yes, or a `gap` reason |
| `label` | display text: a name, a title | yes, or a `gap` reason |
| `grain` | a dimension the user filters or slices by: period, geography, segment | yes, or a `gap` reason |
| `key` | a join or sync key that never reaches the screen | no |
| `provenance` | operational: load timestamps, batch ids, source system names | no |

A column that is both a filter and a displayed value is a `metric` or `label`.
Decide from what the UI does with it, not from its data type.

## Choosing a tier

The tier says who writes the rows. Decide it from the writer, never from how the
table is named.

| Tier | The rows are | Typical sign |
| --- | --- | --- |
| `live` | produced by the data pipeline and served read-only | the synced or serving schema |
| `seeded` | stand-in rows until the real source exists | a seed or staging schema, a fixture loader, a migration that inserts rows |
| `app-written` | written by the app itself | the app holds `INSERT`/`UPDATE` on it |

Where the project keeps each kind in its own schema, the schema tells you the
tier and one schema-to-tier rule can fill the field. Where it does not, find the
writer: a table in the serving schema that a seed script fills is `seeded`,
whatever it is called.

## Markers for what is not known

- `"unverified": "<what is missing> — proof: <query or file>"` on an element whose
  columns, grain or derivation could not be read from code and schema.
- `"gap": "<reason>"` on a displayed column no element shows.
- `"source": "mock"` for values with no table behind them.

An entry with a marker is correct. An entry that guesses is not.

## Mapping to OpenLineage

The registry is not an OpenLineage document, but the two vocabularies line up, so
an export stays possible:

| Registry | OpenLineage column lineage |
| --- | --- |
| `source[].columns` passed through unchanged | `DIRECT` / `IDENTITY` |
| `source[].columns` feeding `appCalc` | `DIRECT` / `TRANSFORMATION` or `AGGREGATION` |
| `source[].params` | `INDIRECT` / `FILTER`, `GROUP_BY` or `SORT` |
| `appCalc.formula` | the transformation `description` |

The OpenLineage JSON Schema declares `type` and `subtype` as plain strings, so a
consumer has to validate the values itself.

## Sources

- OpenLineage column lineage dataset facet, schema 1-2-0 —
  <https://openlineage.io/docs/spec/facets/dataset-facets/column_lineage_facet/> and
  <https://openlineage.io/spec/facets/1-2-0/ColumnLineageDatasetFacet.json>
- The two-registry design, the role and tier vocabularies and the markers come
  from two production data-app builds; the reasons are recorded in this skill's
  body under "Gotchas".
