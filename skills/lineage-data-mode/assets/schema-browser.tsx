"use client"

import { Suspense, use, useState } from "react"
import { useRouter } from "next/navigation"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import {
  DISPLAYED_ROLES,
  columnUse,
  elementsForColumn,
  isCovered,
  loadRegistry,
  statusOf,
  type LineageElement,
  type Registry,
} from "@/lib/lineage/registry"
import { LINEAGE_KEYS, LineageBoundary, useLineageMode } from "./lineage-mode"

/** Route to the element's page with the mode on and the target set. The dot and
 *  the highlighter do the receiving; this only writes the URL. */
function useGoToElement(close: () => void) {
  const router = useRouter()
  return (element: LineageElement, columnRef?: string) => {
    const page = element.page === "*" ? "/" : element.page
    // `page` comes from the registry: only an app path may receive the current filters.
    if (!page.startsWith("/") || page.startsWith("//")) return
    const params = new URLSearchParams(window.location.search) // keep the app's own filters
    params.set(LINEAGE_KEYS.mode, "1")
    params.delete(LINEAGE_KEYS.focus)
    params.delete(LINEAGE_KEYS.column)
    // An element with nothing on the page gets no focus target; its column can still be lit.
    if (element.anchor !== false) params.set(LINEAGE_KEYS.focus, element.id)
    if (columnRef) params.set(LINEAGE_KEYS.column, columnRef)
    close() // first: the dialog hands focus back before the target opens
    // one tick later, so the close is committed before the route changes
    window.setTimeout(() => router.push(`${page}?${params}`), 0)
  }
}

function Chip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="min-h-6 rounded-full border px-2 text-xs hover:bg-muted">
      {children}
    </button>
  )
}

function Columns({ registry, query, goTo }: { registry: Registry; query: string; goTo: ReturnType<typeof useGoToElement> }) {
  const q = query.trim().toLowerCase()
  return Object.entries(registry.tables).map(([table, def]) => {
    const rows = Object.entries(def.columns)
      .map(([column, facts]) => ({ column, facts, shownIn: elementsForColumn(registry, table, column) }))
      .filter(
        ({ column, facts, shownIn }) =>
          !q ||
          [table, column, facts.role, facts.why, facts.gap, ...shownIn.flatMap((el) => [el.id, el.label])].some((s) =>
            s?.toLowerCase().includes(q)
          )
      )
    if (!rows.length) return null
    const all = Object.entries(def.columns)
    const displayed = all.filter(([, facts]) => DISPLAYED_ROLES.has(facts.role))
    const unmapped = displayed.filter(([column]) => !isCovered(registry, table, column))
    return (
      <details key={table} open={q ? true : undefined} className="rounded-lg border p-2">
        <summary className="cursor-pointer text-sm font-medium">
          <span className="font-mono">{table}</span>{" "}
          <span className="font-normal text-muted-foreground">
            {def.tier} · {all.length} columns · {displayed.length} displayed
            {unmapped.length ? ` · ${unmapped.length} shown nowhere` : ""}
          </span>
        </summary>
        <ul className="mt-2 flex flex-col gap-2">
          {rows.map(({ column, facts, shownIn }) => (
            <li key={column} className="text-sm">
              <span className="font-mono font-medium">{column}</span>{" "}
              <span className="text-xs text-muted-foreground">{facts.role}</span>
              {facts.why && <p className="text-xs text-muted-foreground">{facts.why}</p>}
              <div className="mt-1 flex flex-wrap gap-1">
                {shownIn.map((el) => (
                  <Chip key={el.id} onClick={() => goTo(el, `${table}.${column}`)}>
                    {el.label}
                    {columnUse(el, table, column) === "filter" ? " · filter" : ""}
                  </Chip>
                ))}
                {/* A displayed column nothing shows is a gap: say so, with the recorded reason. */}
                {DISPLAYED_ROLES.has(facts.role) && !isCovered(registry, table, column) && (
                  <span className="text-xs font-medium">Shown nowhere{facts.gap ? ` — ${facts.gap}` : ""}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </details>
    )
  })
}

function Elements({ registry, query, goTo }: { registry: Registry; query: string; goTo: ReturnType<typeof useGoToElement> }) {
  const q = query.trim().toLowerCase()
  return (
    <ul className="flex flex-col gap-2">
      {registry.elements
        .filter(
          (el) =>
            !q ||
            [el.id, el.label, el.page, ...(Array.isArray(el.source) ? el.source.flatMap((s) => [s.table, ...s.columns]) : [el.source])].some(
              (s) => s?.toLowerCase().includes(q)
            )
        )
        .map((el) => (
          <li key={el.id} className="flex items-start justify-between gap-2 text-sm">
            <div>
              <Chip onClick={() => goTo(el)}>{el.label}</Chip>{" "}
              <span className="text-xs text-muted-foreground">
                {el.page} · {statusOf(registry, el)}
              </span>
              <p className="font-mono text-xs text-muted-foreground">
                {Array.isArray(el.source)
                  ? el.source.map((s) => (s.columns.length ? `${s.table}(${s.columns.join(", ")})` : s.table)).join(" + ")
                  : el.source}
              </p>
            </div>
          </li>
        ))}
    </ul>
  )
}

function Body({ close }: { close: () => void }) {
  const registry = use(loadRegistry())
  const goTo = useGoToElement(close)
  const [query, setQuery] = useState("")
  const [view, setView] = useState<"columns" | "elements">("columns")
  return (
    <>
      <div className="flex gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search columns, tables, elements"
          aria-label="Search lineage"
          className="h-8 flex-1 rounded-md border px-2 text-sm"
        />
        {(["columns", "elements"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className="rounded-md border px-2 text-xs capitalize aria-pressed:bg-muted">
            {v}
          </button>
        ))}
      </div>
      <div className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
        {view === "columns" ? <Columns registry={registry} query={query} goTo={goTo} /> : <Elements registry={registry} query={query} goTo={goTo} />}
      </div>
    </>
  )
}

function Browser() {
  const { on } = useLineageMode()
  const [open, setOpen] = useState(false)
  if (!on) return null
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="min-h-6 rounded-md px-1.5 text-xs font-medium underline">Browse schema</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Where columns are shown</DialogTitle>
          <DialogDescription>Pick a column to jump to the elements that display it.</DialogDescription>
        </DialogHeader>
        <LineageBoundary>
          <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
            <Body close={() => setOpen(false)} />
          </Suspense>
        </LineageBoundary>
      </DialogContent>
    </Dialog>
  )
}

/** Mount beside the mode toggle. Renders nothing while the mode is off. */
export function SchemaBrowser() {
  return (
    <LineageBoundary>
      <Suspense fallback={null}>
        <Browser />
      </Suspense>
    </LineageBoundary>
  )
}
