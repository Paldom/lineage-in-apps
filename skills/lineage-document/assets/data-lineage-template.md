# Data lineage: <app name>

Generated on <date> from <the files and exports that were read>. Counts in this
document were computed, not typed.

## 1. Flow overview

```mermaid
graph LR
  S1[source system] --> R1[raw.table_a]
  R1 --> V1[serving.v_one]
  V1 --> Y[sync]
  Y --> P1["/route-one"]
```

| Serving object | Source objects | Read by (pages) | Sync mode and schedule | Worst-case age on screen |
| --- | --- | --- | --- | --- |
| `serving.v_one` | `raw.table_a`, `raw.table_b` | `/route-one` | snapshot, daily 05:00 UTC | estimate: source cadence + sync interval, with the assumptions stated; `unknown` if either is unverified |

One row per serving object, including objects that are planned but not built.

## 2. Column-level lineage

One table per serving object. One row per column — every column, in the order of
the definition.

### serving.v_one

Defined in `<path:line>`.

| Target column | Source column(s) | Transformation (verbatim) | Computed in | Filters and grain | Notes |
| --- | --- | --- | --- | --- | --- |
| `col_a` | `raw.table_a.col_a` | pass-through | source | | |
| `col_b` | `raw.table_a.x` | `SUM(a.x) FILTER (WHERE a.state = 'open')` | view | filtered by `raw.table_a.state` = `'open'`; grouped by `col_a` | `state` shapes the value without supplying it |
| `col_c` | none | `'EUR'::text` | view (constant) | | |

"Source column(s)" holds only the columns whose values flow into the target.
Columns that filter, join or group go in "Filters and grain", with the literal
they are compared against.

"Computed in" is one of: `source` (passed through unchanged), `view` (the serving
view or the job that feeds it), `query` (SQL the app sends), `app` (code after the
query; cite `path#symbol`), `none` (defined by the app with no authority behind
it).

A fragment that contains `|` or spans several lines does not fit a table cell:
put it in a fenced `sql` block under the table and write "see below" in the cell.

## 3. Refresh and propagation

One row per source object.

| Source | Refresh mechanism and schedule (evidence) | Feeds | Sync mode | Staleness risk |
| --- | --- | --- | --- | --- |
| `raw.table_a` | hourly, `<path:line>` | `serving.v_one` | snapshot, full | estimate: up to 25 h on screen (hourly load + daily sync) |
| `raw.table_b` | `[UNVERIFIED — no schedule in the repository; proof: the scheduler entry for this load. How recent the data is: SELECT max(loaded_at) FROM raw.table_b]` | `serving.v_one` | snapshot, full | unknown |

Then one short paragraph per timing hazard that exists in this app: a source that
trails another, two time bases on one page, restated periods, manual refreshes.
Name the serving objects and pages each one distorts.

## 4. Impact (reverse lineage)

One row per source object: what stops being right if it changes.

| Source object | Serving objects | Serving columns | Elements and pages |
| --- | --- | --- | --- |
| `raw.table_a` | `serving.v_one` | `col_a`, `col_b` | `kpi-one` on `/route-one` |

Then the highest fan-out inputs: the columns and value sets whose change reaches
the most elements — join keys, filter literals, name casing, period definitions.
Include columns that only appear in `WHERE`, `JOIN` and `GROUP BY`.

## 5. Pending and unverified

- **Planned objects:** each serving object that does not exist yet, the source it
  is waiting for, and what the app shows meanwhile.
- **Unverified edges:** every `[UNVERIFIED — …]` from the sections above, repeated
  here with its proof query.
- **No upstream by design:** objects verified to have no input dependency, such
  as a watermark table the sync writes about itself.
- **Not backed by a table:** elements the registry marks `mock` or `app-config`.
  They get no source lineage; say what the app shows.
