---
name: lineage-data-mode
description: Builds the in-app lineage UI of a React or Next.js data app - a Data mode toggle, a lineage dot and popover on each KPI tile, chart and table, and a schema browser from a serving column to the elements showing it. Use when asked for an in-app data or lineage mode, a lineage popover, a schema browser or column highlight, or to show in the UI where a number comes from. Not for the registry or docs.
---

# lineage-data-mode

Builds the in-app lineage UI on top of the lineage registry, in both directions.
Forward: one toggle, and beside every element a small button whose popover shows
its source columns, the app's own calculation and the data's status. Reverse: a
schema browser that starts from a column, lists every element that reads it, and
jumps there with the column lit. Everything is rendered from the registry; this
skill writes no lineage facts. What a first attempt gets wrong is not the
popover: it is where the flag lives, what the production build does with a URL
hook, what reaches the browser, and a highlight that survives re-renders.

## When to use

- The app has no lineage UI, or more elements need a dot.
- The toggle loses its state, breaks the build, or shows lineage to the wrong users.
- Someone needs to go from a column to the places it appears, or the column
  highlight flickers, fades too early, or lights up nothing.

## When NOT to use

- No registry, or the element asked about has no entry → stop and hand off to
  `lineage-registry`. Never create or fill registry entries from here.
- "Show me the rows behind this number" is a drill-down with its own data
  contract. Lineage answers which column, not which records.
- A graph canvas of the pipeline, or a separate `/lineage` page. A standalone
  page was built once and removed: users wanted the answer in place. Link out to
  the catalog for upstream.
- Not a React app: the contract carries over, these components do not
  (`references/variants.md`).

## Workflow

Build what was asked, and only that. Steps 2–6 are the forward direction ("data
mode", "popover", "where does this number come from"); steps 7–9 the reverse one
(schema browser, column lookup, click-through, highlight); lineage mode as a
whole is both. For a repair, do the steps it touches. Read the assets and the
app files you will change in as few steps as you can before writing.

1. **Check the ground.** `lib/lineage/elements.json`, `columns.json` and
   `registry.ts` must exist. Read the import in `components/ui/popover.tsx`:
   Radix or Base UI. Prefer the project's shipped framework docs
   (`node_modules/next/dist/docs/`) over memory for version details.
2. **Settle who may see lineage, without stalling.** Keep any restriction the
   app's existing lineage or admin features already apply. If the request says
   some roles only, the registry must come from an endpoint that checks the
   session: follow "Lineage for some roles only" in
   `${CLAUDE_SKILL_DIR}/references/variants.md`. Otherwise build for every
   signed-in user, say so in your report and name the alternative. Only for an
   app with no sign-in at all, stop and ask: shipping the registry there
   publishes table names. A hidden toggle or a client-side role check is not
   access control.
3. **Put the flag where the app's other cross-page filters live.** If the app
   has its own URL-state hook, build the flag on it (`lineage=1`) and add the
   key to whatever list carries filters between pages: one mechanism per app. If
   filters are not in the URL, use the storage variant in
   `references/variants.md`. Otherwise use the copied hook as it is. One flag,
   one toggle, called "Data mode".
4. **Copy the forward assets** into `components/lineage/` and adapt imports:
   `${CLAUDE_SKILL_DIR}/assets/lineage-mode.tsx` (flag hook, toggle, carrying
   link, error boundary), `${CLAUDE_SKILL_DIR}/assets/lineage-dot.tsx` (dot and
   popover), and `${CLAUDE_SKILL_DIR}/assets/lineage.css` into the global
   stylesheet. Restyle with the app's tokens; set `--lineage-accent` to the app's
   accent as a complete colour. Keep the mechanics.
5. **Mount the toggle once**, at the end of the row that is on every page, and
   carry the flag across navigation: `<Link>` drops the query string, so use
   `LineageLink` or add the flag to the app's own carry helper.
6. **Wire the dots in scope.** For data mode on a page or the whole app: every
   registered element on those pages. For a narrower request: the elements it
   names. KPI tiles take an optional `lineageId` prop; chart and table cards get
   one `<LineageDot id="…" />` in their header. The id is a string literal from
   `elements.json`. Mark the widget's container with `data-slot="card"` or
   `data-lineage-scope`. Components carry ids and `data-lineage-col` anchors,
   and no other lineage text: no formula, description or status.
7. **Copy the reverse assets:** `${CLAUDE_SKILL_DIR}/assets/schema-browser.tsx`
   and `${CLAUDE_SKILL_DIR}/assets/lineage-highlighter.tsx`. Mount
   `<SchemaBrowser />` beside the toggle and `<LineageHighlighter />` once in the
   root layout. If the app's own dot or registry module lacks an export these
   files import, add that export only, following the forward assets.
8. **Tag what can be pointed at:** `data-lineage-col="table.column"` on table
   header cells (required for any table with more than one column) and on
   single values where it is cheap; several columns go space-separated.
9. **Keep the click-through contract.** A click keeps the app's own filters,
   clears any old `focus` and `fcol`, then sets `lineage=1`, `focus=<element id>`
   and, for a column, `fcol=<table.column>`; closes the dialog, then navigates
   one tick later; sends `"page": "*"` to the home route and refuses a `page`
   that is not an app path; sets no `focus` for `"anchor": false`.
10. **Verify once, at the end, against a production build** (`next build`, then
    a browser on `next start`), for what you built:
    - the build passes and routes that were static still are;
    - mode off → no `[data-lineage-anchor]` node; mode on → every dot in scope is
      there, and its card shows source, filters, calculation and status;
    - Tab reaches a dot, Enter opens it, Escape closes it and returns focus; the
      mode survives a page change;
    - a column chip lands on the element's page with the column outlined until
      Clear, a message naming it, and the popover closed;
    - an element row lands, flashes the card once and leaves its popover open;
    - an untagged element still gets a beaconed dot and a ring on the nearest
      card only; a made-up `?fcol=` does nothing; a displayed column no element
      shows is listed as a gap with its reason.
    State plainly what you could not run.

## Output

- `components/lineage/` with what was asked for, mounted; a dot on every element
  in scope; header cells tagged if step 8 ran.
- A report: per-page count of wired elements read from the registry, anything in
  scope left unwired, the audience you built for, and what you could not verify.

## Gotchas

- **`useSearchParams` works in `next dev` and fails `next build`** on prerendered
  routes unless the caller is under `<Suspense>`. Wrap the smallest leaf; a
  provider that reads the URL around `{children}` makes the whole page
  client-rendered.
- **When you write the flag yourself, use `history.replaceState(null, …)`.**
  `router.replace` re-runs the page's Server Components on every flip, and a
  non-null state object makes Next.js skip the sync.
- **A dot inside a clickable tile is invalid HTML.** If the tile is a link or a
  button, render the dot as a sibling. No real Switch inside the toggle either.
- **Radix closes a popover that opens while a dialog returns focus**: hence the
  350 ms deferral before a `?focus=` target opens. Keep it.
- **Click, not hover; nothing at rest.** No hover on touch, and no frames or
  badges on every card: a dot per element is the whole affordance.
- **A highlight added with `classList` disappears** on the next re-render, and
  late rows never get it. The column highlight is one stylesheet rule on an
  attribute already in the markup, and it stays until Clear.
- **Never interpolate `fcol` or `focus` as received.** Resolve against the
  registry, ignore if unknown, then `CSS.escape`.
- **A column click must not open the popover:** the card covers the value. With
  `fcol` present the dot stays closed.
- **Hidden routes stay in the document.** Pick the first node `isOnScreen`
  accepts, keep looking for up to two seconds, and with a chosen element light
  only its own value, card or dot.
- **Lineage must not break the page.** Every mounted piece sits in
  `LineageBoundary`; the flag is false until hydration.

## Files

- `assets/lineage-mode.tsx`, `assets/lineage-dot.tsx`, `assets/lineage.css` —
  forward direction, step 4. `assets/schema-browser.tsx`,
  `assets/lineage-highlighter.tsx` — reverse direction, step 7.
- `references/variants.md` — restricted audience, storage-backed flag, other
  routers. Read at steps 2 and 3 when the default does not fit.
- `references/platform-notes.md` — framework, primitive and accessibility facts
  behind the forward gotchas, with sources. Read for a build or focus problem.
- `references/highlight-notes.md` — why a constructed stylesheet, the three
  highlight tiers, CSP and accessibility. Read before changing the highlight.
