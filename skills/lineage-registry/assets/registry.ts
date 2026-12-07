// Typed access to the two lineage data files. No lineage fact lives in code:
// edit elements.json / columns.json, never a component.

export type Tier = "live" | "seeded" | "app-written"
export type Role = "metric" | "label" | "grain" | "key" | "provenance"
export type SourceRef = {
  /** Logical name exactly as the app's SQL references it — no environment suffix. */
  table: string
  /** Columns whose values reach the screen (directly or through appCalc). Empty for
   *  a row count or a filter control, which shows no column value. */
  columns: string[]
  /** Columns that only filter or slice the query. */
  params?: string[]
  /** Where the query lives: "path#symbol" or "METHOD /route". */
  queryRef?: string
}
export type AppCalc = {
  /** Name of the computed value as the user reads it; set it when an element has several. */
  label?: string
  formula: string
  inputs: string[]
  /** "path#symbol" of the query or function that computes it. */
  codeRef: string
}
export type LineageElement = {
  /** One id per placement: the join key between this file, the DOM anchor and the URL. */
  id: string
  /** Route the placement lives on; "*" for chrome that is on every page. */
  page: string
  /** Label as the user reads it in the UI. */
  label: string
  source: SourceRef[] | "app-config" | "mock"
  /** What the app still computes after the query. A list when the element shows
   *  several computed values, such as a table with two derived columns. */
  appCalc?: AppCalc | AppCalc[]
  /** What is not proven about this entry, and the query that would prove it. */
  unverified?: string
  note?: string
  /** false = listed in the reverse lookup, but there is nothing on the page to scroll to. */
  anchor?: boolean
}
export type LineageColumn = { role: Role; why: string; gap?: string }
export type LineageTable = { tier: Tier; upstream?: string; columns: Record<string, LineageColumn> }
export type Status = Tier | "app-config" | "mock" | "unknown"
export type Registry = {
  elements: LineageElement[]
  tables: Record<string, LineageTable>
  /** A Map on purpose: ids arrive from the URL, and a plain object would also
   *  answer for "constructor" or "toString". */
  byId: Map<string, LineageElement>
}

/** Roles a user can see on screen; only these need an element or a recorded gap. */
export const DISPLAYED_ROLES: ReadonlySet<Role> = new Set<Role>(["metric", "label", "grain"])

let cached: Promise<Registry> | undefined

/** Loaded on first use, so the app ships none of it while the mode is off.
 *  This is a download, not a permission: anyone who can load the app can fetch
 *  these files. If lineage is for some roles only, replace the imports with a
 *  fetch of an endpoint that checks the session (the lineage-data-mode skill has
 *  the pattern). */
export function loadRegistry(): Promise<Registry> {
  cached ??= Promise.all([import("./elements.json"), import("./columns.json")])
    .then(([e, c]) => buildRegistry(e.default.elements as LineageElement[], c.default.tables as Record<string, LineageTable>))
    .catch((error) => {
      cached = undefined // a failed load must not stick for the life of the page
      throw error
    })
  return cached
}

/** Forget the loaded registry. Call it when the signed-in user changes, so one
 *  user's lineage is never shown to the next. */
export function resetRegistry() {
  cached = undefined
}

export function buildRegistry(elements: LineageElement[], tables: Record<string, LineageTable>): Registry {
  return { elements, tables, byId: new Map(elements.map((el) => [el.id, el])) }
}

const WORST_FIRST: Status[] = ["unknown", "seeded", "app-written", "live"]

/** Trust is derived from where the rows come from, never typed per element: one
 *  edit to a table's tier re-labels every element that reads it. */
export function statusOf(registry: Registry, element: LineageElement): Status {
  if (typeof element.source === "string") {
    return element.source === "mock" || element.source === "app-config" ? element.source : "unknown"
  }
  const tiers = element.source.map((s): Status => registry.tables[s.table]?.tier ?? "unknown")
  return WORST_FIRST.find((t) => tiers.includes(t)) ?? "unknown"
}

/** How an element uses a column: its value reaches the screen, or it only
 *  filters, groups or orders the query. null when the element does not read it. */
export function columnUse(element: LineageElement, table: string, column: string): "shown" | "filter" | null {
  if (typeof element.source === "string") return null
  let use: "filter" | null = null
  for (const source of element.source) {
    if (source.table !== table) continue
    if (source.columns.includes(column)) return "shown"
    if (source.params?.includes(column)) use = "filter"
  }
  return use
}

/** Whether a displayed column is accounted for: an element with something on the
 *  page shows its value, or — for a grain column — an element filters on it. The
 *  coverage check applies the same rule, so the dialog and the build agree. */
export function isCovered(registry: Registry, table: string, column: string): boolean {
  const role = registry.tables[table]?.columns[column]?.role
  return registry.elements.some((el) => {
    const use = columnUse(el, table, column)
    return (use === "shown" && el.anchor !== false) || (use !== null && role === "grain")
  })
}

/** The reverse direction, derived from the same file so the two cannot disagree. */
export function elementsForColumn(registry: Registry, table: string, column: string): LineageElement[] {
  return registry.elements.filter((el) => columnUse(el, table, column) !== null)
}

/** "table.column" → its parts, or null unless both exist in the registry. Every
 *  URL value passes through this before it is used in a selector or a lookup.
 *  Matched against the registry's own table keys, so dots inside a table or
 *  column name are fine, and own properties only, so "t.constructor" is not a column. */
export function resolveColumn(registry: Registry, ref: string | null): { table: string; column: string } | null {
  if (!ref) return null
  for (const table of Object.keys(registry.tables)) {
    if (!ref.startsWith(`${table}.`)) continue
    const column = ref.slice(table.length + 1)
    if (Object.hasOwn(registry.tables[table].columns, column)) return { table, column }
  }
  return null
}
