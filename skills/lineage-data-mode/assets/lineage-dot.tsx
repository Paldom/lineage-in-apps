"use client"

import { Suspense, use, useEffect, useId, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { elementsForColumn, loadRegistry, resolveColumn, statusOf, type Status } from "@/lib/lineage/registry"
import { LINEAGE_KEYS, LineageBoundary, patchQuery, useLineageMode } from "./lineage-mode"

const STATUS_LABEL: Record<Status, string> = {
  live: "Live from the serving database",
  seeded: "Seeded — awaiting its source",
  "app-written": "Written by this app",
  "app-config": "App configuration, no table",
  mock: "Illustrative (mock)",
  unknown: "Table not in the column registry",
}

/** The widget a dot belongs to: what gets scrolled to and flashed. */
export const LINEAGE_SCOPE = "[data-slot='card'], [data-lineage-scope]"

export function anchorSelector(id: string) {
  return `[data-lineage-anchor="${CSS.escape(id)}"]`
}

/** On screen for a user: laid out, not hidden by visibility or opacity. Routes the
 *  framework keeps alive stay in the document, hidden, and must not win. */
export function isOnScreen(el: Element) {
  // checkVisibility is missing before Safari 17.4; a laid-out box is the fallback.
  return typeof el.checkVisibility === "function"
    ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    : el.getClientRects().length > 0
}

/** Upstream links come from the registry: https or app-relative only, and never
 *  the protocol-relative `//host` form. */
function safeHref(href: string | undefined) {
  return href && /^(https:\/\/|\/(?![\/\\]))/.test(href) ? href : undefined
}

function Dot({ id, className }: { id: string; className?: string }) {
  const { on } = useLineageMode()
  const searchParams = useSearchParams()
  const focusId = searchParams.get(LINEAGE_KEYS.focus)
  const focusColumn = searchParams.get(LINEAGE_KEYS.column)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [flash, setFlash] = useState(false)
  const titleId = useId()

  // Deep-link receiver: ?focus=<id> scrolls to this element, flashes it and opens
  // its card. A column target (?fcol) belongs to the highlighter instead — an open
  // card would cover the value it points at.
  useEffect(() => {
    if (!on || focusColumn || focusId !== id) return
    // Deferred: a dialog that navigated here hands focus back to its own trigger as
    // it closes, and a popover opened in the same tick reads that as an outside
    // focus and closes at once.
    const timer = window.setTimeout(() => {
      const button = triggerRef.current
      // One id can be anchored several times, and kept-alive routes stay in the DOM
      // hidden: only the first visible anchor reacts.
      const first = Array.from(document.querySelectorAll<HTMLElement>(anchorSelector(id))).find(isOnScreen)
      if (!button || first !== button) return
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ;(button.closest<HTMLElement>(LINEAGE_SCOPE) ?? button).scrollIntoView({
        behavior: calm ? "auto" : "smooth",
        block: "center",
      })
      button.focus({ preventScroll: true })
      setFlash(true)
      setOpen(true)
      patchQuery({ [LINEAGE_KEYS.focus]: null }) // one-shot: a reload must not replay it
    }, 350)
    return () => window.clearTimeout(timer)
  }, [on, focusId, focusColumn, id])

  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(false), 2200)
    return () => window.clearTimeout(timer)
  }, [flash])

  if (!on) return null // off renders nothing, and loads nothing
  const registry = use(loadRegistry())
  const entry = registry.byId.get(id)
  if (!entry) {
    if (process.env.NODE_ENV !== "production") console.warn(`lineage: no registry entry for "${id}"`)
    return null
  }
  const status = statusOf(registry, entry)
  const sources = Array.isArray(entry.source) ? entry.source : []
  // one calculation or a list of them: a table with two derived columns has two
  const calcs = [entry.appCalc ?? []].flat()
  // A column target lights this dot up as a beacon: the guaranteed floor when
  // neither a tagged value nor a card is there to highlight.
  const target = resolveColumn(registry, focusColumn)
  const beacon =
    target !== null &&
    (focusId ? focusId === id : elementsForColumn(registry, target.table, target.column).includes(entry))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        ref={triggerRef}
        data-lineage-anchor={id}
        data-lineage-flash={flash ? "" : undefined}
        data-lineage-beacon={beacon ? "" : undefined}
        aria-label={`Data lineage: ${entry.label}`}
        className={`lineage-dot inline-flex size-6 shrink-0 items-center justify-center rounded-full ${className ?? ""}`}
      >
        <svg aria-hidden viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <ellipse cx="8" cy="4" rx="5" ry="2" />
          <path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" />
        </svg>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-labelledby={titleId}
        className="max-h-[70vh] w-96 max-w-[calc(100vw-2rem)] gap-3 overflow-y-auto"
      >
        <div>
          <p id={titleId} className="text-sm font-semibold">
            {entry.label}
          </p>
          <p className="text-xs text-muted-foreground" data-lineage-status={status}>
            {STATUS_LABEL[status]}
          </p>
        </div>
        <section>
          <h4 className="text-xs font-medium uppercase text-muted-foreground">Source</h4>
          {sources.length === 0 && <p className="text-sm">No serving table.</p>}
          {sources.map((source) => (
            <div key={source.table} className="mt-1">
              {source.columns.length ? (
                <ul className="font-mono text-xs">
                  {source.columns.map((column) => (
                    <li key={column}>
                      <span className="text-muted-foreground">{source.table}.</span>
                      {column}
                    </li>
                  ))}
                </ul>
              ) : (
                // a row count or a filter reads the table without showing a column
                <p className="font-mono text-xs">{source.table}</p>
              )}
              {source.params?.length ? (
                <p className="text-xs text-muted-foreground">Filtered by: {source.params.join(", ")}</p>
              ) : null}
              {safeHref(registry.tables[source.table]?.upstream) && (
                <a className="text-xs underline" href={safeHref(registry.tables[source.table]?.upstream)}>
                  Upstream of {source.table}
                </a>
              )}
            </div>
          ))}
        </section>
        {calcs.length > 0 && (
          <section>
            <h4 className="text-xs font-medium uppercase text-muted-foreground">Computed in the app</h4>
            {calcs.map((calc, index) => (
              // the list is fixed for the life of the page, so its order is a stable key
              <div key={index} className="mt-2 first-of-type:mt-0">
                <p className="text-sm">
                  {calc.label && <strong>{calc.label}: </strong>}
                  {calc.formula}
                </p>
                <p className="font-mono text-xs text-muted-foreground">{calc.codeRef}</p>
              </div>
            ))}
          </section>
        )}
        {entry.unverified && (
          <p className="border-l-2 pl-2 text-sm">
            <strong>Unverified:</strong> {entry.unverified}
          </p>
        )}
        {entry.note && <p className="border-l-2 pl-2 text-sm italic">{entry.note}</p>}
      </PopoverContent>
    </Popover>
  )
}

/** One per KPI tile, chart card and table header. Carries its own Suspense
 *  boundary, so a prerendered page stays prerendered around it, and its own
 *  error boundary, so a lineage failure never takes the page down. */
export function LineageDot(props: { id: string; className?: string }) {
  return (
    <LineageBoundary>
      <Suspense fallback={null}>
        <Dot {...props} />
      </Suspense>
    </LineageBoundary>
  )
}
