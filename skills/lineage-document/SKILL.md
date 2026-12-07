---
name: lineage-document
description: Writes the end-to-end data lineage document for a data app - each serving table column traced back to its source columns with the transformation SQL, refresh chain, impact analysis and unverified edges. Use when asked to document data lineage, write or update a lineage doc, trace serving columns upstream, or analyse what a source or schema change breaks. Not for in-app lineage UI or the registry.
---

# lineage-document

Writes the upstream half of lineage as one document: source objects → serving
views or tables → sync → app pages. The catalog's lineage ends at the serving
table and cannot see the app, so this document is the record of the last hops and
of everything the catalog could not parse. A first draft usually goes wrong in
three ways: it covers the interesting columns and summarises the rest, it
paraphrases SQL, and it fills unknown schedules and grains with plausible guesses.

## When to use

- A lineage document is asked for, for engineers, operations or governance.
- A serving view changed and the existing document has to follow.
- A source is about to change and someone needs the blast radius, down to the
  element on the page.

## When NOT to use

- Mapping UI elements to serving columns → `lineage-registry`. This document
  reads that registry to reach pages and elements; it does not write it.
- Showing lineage in the app → `lineage-data-mode`.
- Checking the registry for drift → `lineage-registry`.
- Explaining what lineage is, or setting up lineage capture in a pipeline tool.

## Workflow

1. **Collect the evidence before writing.** The serving object definitions (DDL,
   view SQL, dbt models), the sync or replication plan, ingestion schedules, and
   the app side: `lib/lineage/elements.json` if it exists, otherwise the queries
   the app sends and the code that transforms their results. Where each kind of
   evidence can come from, and where catalog lineage stops, is in
   `${CLAUDE_SKILL_DIR}/references/upstream-sources.md`. List what you found and
   what you did not; a consumer you could not resolve is unverified, not absent.
2. **Enumerate the serving objects** from the schema, including objects that are
   planned but not built. That list fixes the document's scope.
3. **Walk each one backward:** definition → every column → its source columns →
   the source object's refresh. Take notes per column; do not write prose yet.
4. **Write the document from the template**
   `${CLAUDE_SKILL_DIR}/assets/data-lineage-template.md`: all five sections, in
   order, none merged or skipped. A full document goes to `docs/data-lineage.md`
   unless the user names another path.
5. **Invert it for section 4.** For each source object, the serving objects,
   columns, elements and pages downstream of it. Then rank the inputs by how many
   elements they reach.
6. **Collect section 5.** Every unverified edge from the earlier sections, each
   with its proof query, plus every planned object.
7. **Check your own document** against the rules below, then report what is
   unverified. Stop there: no roadmap, no recommendations nobody asked for.

For an update, re-read the changed definition and rewrite the affected rows in
every section they appear in, including impact. Leave untouched sections as they
are.

For an impact question alone, go forward, not backward: collect the evidence,
list every serving object whose definition mentions the source that is changing,
then for each one the columns that depend on it — directly or through a filter,
join or grouping — and the elements and pages that read those columns. Write only
that analysis, under the same rules, and say which serving columns are safe.

## Rules

- **Every column gets a row.** Pass-through columns, constants, keys and load
  timestamps included. "The remaining columns are passed through" is not lineage.
- **Transformations are quoted, not described.** Copy the SQL fragment from the
  definition, exactly, in backticks. For a rename write `pass-through` and the
  source name. Never retype SQL from memory.
- **One exception to quoting: secrets.** A fragment that holds a credential, a
  token, a signed URL or personal data is quoted with that span replaced by
  `<redacted>`, and cited by `path:line`.
- **`SELECT *` is not a column.** Expand it from the source's schema. If the
  columns cannot be listed, write one unverified edge for the object and no rows.
- **List every contributing column.** Columns whose values flow in go in "Source
  column(s)"; the ones a value is filtered, joined or grouped by go in "Filters
  and grain", with the literal they are compared against.
- **No table, no lineage.** An element the registry marks `mock` or `app-config`
  gets no source trail. It is listed in section 5 with what the app shows.
- **Nothing is assumed.** A schedule, grain, cadence or derivation that the
  evidence does not state is written as
  `[UNVERIFIED — <what is missing>; proof: <query>]`. A blank cell in the evidence
  is unverified, not "daily".
- **Planned objects stay in.** They appear in sections 1 and 5 as pending, with
  what the app shows in the meantime.
- **Cite, do not re-derive.** Each fact points at a file and line, or names the
  export it came from.
- **Counts are computed** from the registry or the definitions, with the date.

## Output

- The document, or the single analysis that was asked for.
- A closing summary of three lines: what was covered, how many edges are
  unverified, which evidence was missing.

## Gotchas

- **Indirect inputs are the ones that get missed.** A column that only appears in
  a `WHERE`, `FILTER`, `JOIN` or `GROUP BY` changes the number without being in
  it. Impact analysis that follows select lists only will call such a change safe.
- **Value sets are the highest fan-out edges.** Status literals, category codes,
  name casing and geography spellings are compared in many places. Quote the
  literal a filter compares against.
- **Refresh metadata ages faster than anything else.** Write it with its evidence
  and the date, or mark it unverified. A stale schedule is worse than none.
- **Sources drift independently.** One source can trail another by weeks. Give
  freshness per source, never one date for a page.
- **Two time bases on one page need a sentence.** Users compare a weekly figure
  with a daily one unless told otherwise.
- **A reconstructed view definition is not the original text.** Say which one is
  being quoted.
- **An empty catalog query means nothing was recorded**, not that nothing depends
  on the object.
- **Lineage is column-level.** It does not say which rows produced a figure; say
  so when a reader expects record-level traceability.

## Files

- `assets/data-lineage-template.md` — the five sections with their table
  headers. Use at step 4.
- `references/upstream-sources.md` — where evidence comes from, each platform's
  limits, proof-query shapes, direct and indirect inputs; with sources. Read at
  step 1, and when writing a proof query.
