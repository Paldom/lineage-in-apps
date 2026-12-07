# Where upstream lineage evidence comes from, and where each source stops

The document cites evidence; it does not derive lineage from table names. Use the
sources below in this order, and write down which one each edge came from. Every
platform fact here was checked against the linked documentation on 2026-12-04;
platforms change, so re-check a limit before quoting it to a stakeholder.

**Contents:** [View and model definitions](#1-view-and-model-definitions) ·
[Catalog lineage](#2-catalog-lineage) · [Parsing SQL yourself](#3-parsing-sql-yourself) ·
[Proof queries](#proof-queries) · [Direct and indirect inputs](#direct-and-indirect-inputs) ·
[Sources](#sources)

## 1. View and model definitions

The SQL that defines a serving object is the strongest evidence, because the
transformation text can be quoted from it.

- **Files in the repository** (DDL, migrations, dbt models): quote from them and
  cite `path:line`.
- **PostgreSQL:** `pg_get_viewdef('schema.view'::regclass, true)`. It returns a
  reconstruction, not the text that was typed: aliases and `GROUP BY 1` come back
  rewritten. Say so when quoting it. `information_schema.views.view_definition` is
  NULL unless the current role owns the view.
- **Databricks:** `information_schema.views.view_definition` holds the text only
  for views the user owns; NULL means "not visible to this role", not "no
  definition". `DESCRIBE EXTENDED … AS JSON` (Databricks Runtime 16.2 and later)
  includes `view_text`.
- **Repository and database disagree:** quote the definition the app actually
  reads, and cite the other as stale.
- **dbt:** `manifest.json` gives model-level parents (`depends_on.nodes`) and
  column descriptions, and has no column-level lineage. Column lineage exists
  locally only on dbt v2 with strict static analysis, and on the dbt platform's
  catalog on Enterprise plans. It tracks select expressions, not joins or filters.

## 2. Catalog lineage

Use the catalog to confirm table-to-table edges and to find consumers nobody
remembered. Each one has a wall.

| Platform | What you can query | Column level | Where it stops |
| --- | --- | --- | --- |
| Databricks Unity Catalog | `system.access.table_lineage`, `system.access.column_lineage` (`source_table_full_name`, `source_column_name`, `target_table_full_name`, `target_column_name`, `entity_type`, `event_time`) | yes | 395 days of history in system tables by default. No column lineage through UDFs. Renamed objects lose their lineage. Externally registered lineage is not in system tables. No entity for a custom app. |
| Lakebase synced tables | appears in Unity Catalog lineage | no, table level | The graph ends at the synced table object; the Postgres table the app reads is not in it. |
| Snowflake | `SNOWFLAKE.CORE.GET_LINEAGE(object, domain, direction, distance)` | yes (`COLUMN` domain) | Enterprise Edition. One year. Distance at most 5. Tables used only to filter or join are left out. |
| Google Knowledge Catalog | Data Lineage API | yes, for BigQuery jobs | 30 days. Top-level columns only. Falls back to table level on large jobs. |

An empty result from any of these means "nothing recorded in the window", not "no
dependency". Do not write an edge as absent on that basis.

To register the app itself as a downstream node, Unity Catalog's external lineage
API accepts custom objects with column mappings, and Snowflake accepts OpenLineage
events. That is a deployment decision for the catalog owner, not part of writing
this document.

## 3. Parsing SQL yourself

When there is SQL but no catalog, a parser can produce column edges. `sqlglot`'s
`lineage()` needs the schema to be passed in (required since version 30.22):
without it, `SELECT *` cannot be expanded and unqualified columns cannot be
attributed to a table. Pass the deployed dialect and the definitions of upstream
views as well. Treat a leaf the parser could not resolve as unverified, and read
joins and filters yourself: the result describes select expressions. Dynamic SQL,
stored procedures and non-SQL transformations are not covered; mark those edges
unverified.

Do not add a parser dependency to the project to write a document. Use one only
if it is already there.

## Proof queries

An unverified edge is closed by a query someone can run. Write the query, not a
description of it.

| Unknown | Proof query shape | What it proves |
| --- | --- | --- |
| How fresh a source is | `SELECT max(<load or period column>) FROM <source>` | the latest load recorded, not the schedule |
| How often it has been loading | `SELECT date_trunc('day', <load column>), count(*) FROM <source> GROUP BY 1 ORDER BY 1 DESC LIMIT 14` | observed activity; the configured cadence is in the scheduler |
| The grain of a table | `SELECT count(*), count(DISTINCT (<candidate key columns>)) FROM <table>` | whether the key is unique |
| Whether a rollup row exists | `SELECT DISTINCT <dimension> FROM <table>` | the value set |
| Whether two sources agree on a value set | `(SELECT <code> FROM <a> EXCEPT SELECT <code> FROM <b>) UNION ALL (SELECT <code> FROM <b> EXCEPT SELECT <code> FROM <a>)` | codes present on one side only |
| Whether a derived column matches its formula | recompute the formula from the source tables at the target's grain as a subquery, join it to the view on the grain columns, and count rows where the two values differ or one side is missing | that the definition in the document is the one in force |

A row-level check such as `WHERE <column> IS DISTINCT FROM <expression>` only
works when the expression is not an aggregate and its inputs are columns of the
relation being scanned.

## Direct and indirect inputs

A column can change a result without ever being selected. OpenLineage names the
two kinds, and the document's "Source column(s)" and "Filters and grain" cells
follow the same split:

| Kind | Subtypes | In SQL |
| --- | --- | --- |
| `DIRECT` | `IDENTITY`, `TRANSFORMATION`, `AGGREGATION` | the select list |
| `INDIRECT` | `JOIN`, `GROUP_BY`, `FILTER`, `SORT`, `WINDOW`, `CONDITIONAL` | `JOIN … ON`, `GROUP BY`, `WHERE` and `FILTER`, `ORDER BY`, window frames, `CASE` conditions |

Impact analysis has to follow both. A status code that is only ever compared in a
`WHERE` clause is the classic input that breaks every figure while appearing in
none of them.

## Sources

- PostgreSQL system information functions — <https://www.postgresql.org/docs/current/functions-info.html>
- PostgreSQL `information_schema.views` — <https://www.postgresql.org/docs/current/infoschema-views.html>
- Databricks `information_schema.views` — <https://docs.databricks.com/aws/en/sql/language-manual/information-schema/views>
- Databricks `DESCRIBE TABLE` — <https://docs.databricks.com/aws/en/sql/language-manual/sql-ref-syntax-aux-describe-table>
- Databricks lineage system tables — <https://docs.databricks.com/aws/en/admin/system-tables/lineage>
- Databricks lineage and its limitations — <https://docs.databricks.com/aws/en/data-governance/unity-catalog/data-lineage>
- Databricks external lineage — <https://docs.databricks.com/aws/en/data-governance/unity-catalog/external-lineage>
- Lakebase synced tables — <https://docs.databricks.com/aws/en/oltp/projects/sync-tables>
- Snowflake `GET_LINEAGE` — <https://docs.snowflake.com/en/sql-reference/functions/get_lineage-snowflake-core>
- Snowflake external lineage — <https://docs.snowflake.com/en/user-guide/external-lineage>
- Google Knowledge Catalog data lineage — <https://docs.cloud.google.com/dataplex/docs/about-data-lineage>
- dbt column-level lineage — <https://docs.getdbt.com/docs/explore/column-level-lineage>
- dbt manifest — <https://docs.getdbt.com/reference/artifacts/manifest-json>
- sqlglot lineage — <https://sqlglot.com/sqlglot/lineage.html>
- OpenLineage column lineage facet — <https://openlineage.io/docs/spec/facets/dataset-facets/column_lineage_facet/>
