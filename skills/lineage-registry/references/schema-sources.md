# Where to read table, column and comment facts

The registry copies names and comments; it never invents them. Use the first
source below that the project has, and say which one you used.

Facts checked against the linked documentation on 2026-12-04.

## 1. DDL or migrations in the repository

`CREATE TABLE` / `CREATE VIEW` statements and `COMMENT ON COLUMN … IS '…'` lines
are the cheapest source. A view defined as `SELECT *` gives its columns only
through the table underneath it; read that table.

## 2. An export from the serving database

Ask the user to run the export; do not connect to a database from a skill. The
file is committed only if table names and comments may live in the repository.

**PostgreSQL** (including Lakebase). Read the system catalogs:
`information_schema.columns` has no comment column and does not list materialized
views. Replace `<schema>`:

```sql
SELECT n.nspname AS table_schema, c.relname AS table_name, a.attname AS column_name, col_description(c.oid, a.attnum) AS comment
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid
WHERE n.nspname = '<schema>' AND c.relkind IN ('r', 'v', 'm', 'p', 'f')
  AND a.attnum > 0 AND NOT a.attisdropped
ORDER BY 1, 2, a.attnum;
```

`relkind` values: `r` table, `v` view, `m` materialized view, `p` partitioned
table, `f` foreign table.

View text: `pg_get_viewdef('serving.v_name'::regclass, true)` returns a
reconstruction of the view, not the SQL that was originally typed.
`information_schema.views.view_definition` is NULL unless the current role owns
the view.

**Databricks SQL / Unity Catalog.** Here the comment is a column of the view:

```sql
SELECT table_schema, table_name, column_name, comment
FROM system.information_schema.columns
WHERE table_catalog = '<catalog>' AND table_schema = '<schema>'
ORDER BY 1, 2, ordinal_position;
```

`information_schema.views.view_definition` holds the text only for views the
current user owns; otherwise it is NULL. `DESCRIBE TABLE` returns `col_name`,
`data_type` and `comment`.

## 3. dbt artifacts

`target/manifest.json` → `nodes.<id>.columns.<column>.description` carries the
documented description of each model column, and `nodes.<id>.depends_on.nodes`
the model-level parents. It contains no column-level lineage.

## What the catalog will not give you

Automatic lineage ends before the app, which is why the registry exists:

- **Unity Catalog** records lineage for notebooks, jobs, pipelines, queries and
  dashboards. Nothing in it represents a custom web app or its UI elements.
- **Lakebase synced tables** appear in Unity Catalog lineage at table level only,
  and the graph ends at the synced table object. The Postgres table the app
  queries is not in it.
- **Snowflake** `GET_LINEAGE` and **Google** Knowledge Catalog lineage cover their
  own objects; nodes for anything else exist only if someone sends them.
- **dbt exposures** can declare an application as a downstream node, but only at
  model level and only by hand.

So the app-side hop — query, client-side calculation, UI element — is recorded in
this registry, and the registry's `upstream` field links to the catalog for the
rest.

## Sources

- PostgreSQL `information_schema.columns` — <https://www.postgresql.org/docs/current/infoschema-columns.html>
- PostgreSQL `pg_class` — <https://www.postgresql.org/docs/current/catalog-pg-class.html>
- PostgreSQL comment and view functions — <https://www.postgresql.org/docs/current/functions-info.html>
- PostgreSQL `information_schema.views` — <https://www.postgresql.org/docs/current/infoschema-views.html>
- Databricks `information_schema.columns` — <https://docs.databricks.com/aws/en/sql/language-manual/information-schema/columns>
- Databricks `information_schema.views` — <https://docs.databricks.com/aws/en/sql/language-manual/information-schema/views>
- Databricks lineage system tables — <https://docs.databricks.com/aws/en/admin/system-tables/lineage>
- Lakebase synced tables — <https://docs.databricks.com/aws/en/oltp/projects/sync-tables>
- Snowflake `GET_LINEAGE` — <https://docs.snowflake.com/en/sql-reference/functions/get_lineage-snowflake-core>
- Google Knowledge Catalog data lineage — <https://docs.cloud.google.com/dataplex/docs/about-data-lineage>
- dbt manifest — <https://docs.getdbt.com/reference/artifacts/manifest-json>
- dbt exposures — <https://docs.getdbt.com/docs/build/exposures>
