"use client"

import { Suspense, use, useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { elementsForColumn, loadRegistry, resolveColumn } from "@/lib/lineage/registry"
import { LINEAGE_SCOPE, anchorSelector, isOnScreen } from "./lineage-dot"
import { LINEAGE_KEYS, LineageBoundary, patchQuery, useLineageMode } from "./lineage-mode"

// One constructed stylesheet for the whole page. Its rule matches attributes that
// are already in the markup, so it survives every re-render — a class added by
// hand does not. No <style> element either, so a strict CSP needs no nonce.
let sheet: CSSStyleSheet | undefined

function valueSelector(ref: string) {
  return `[data-lineage-col~="${CSS.escape(ref)}"]`
}

function setValueRule(ref: string | null) {
  if (!sheet) {
    if (!ref) return
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets.push(sheet)
  }
  const value = ref && valueSelector(ref)
  const scope = ':is([data-slot="card"],[data-lineage-scope])'
  sheet.replaceSync(
    value
      ? `${value}{outline:3px solid var(--lineage-accent);outline-offset:2px;border-radius:4px;scroll-margin-top:7rem;` +
          `background-color:color-mix(in oklab,var(--lineage-accent) 20%,transparent)}` +
          // table cells sit edge to edge: draw inside them so a column reads as one band
          `:is(td,th)${value}{outline-offset:-2px;border-radius:0}` +
          // the card ring steps back where an exact value is already lit
          `${scope}:has([data-lineage-beacon]):has(${value}){outline:none!important}`
      : ""
  )
}

/** First match that is actually on screen: kept-alive routes stay in the DOM hidden. */
function visible(selector: string, root: ParentNode = document) {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).find(isOnScreen)
}

function Highlighter() {
  const { on } = useLineageMode()
  const searchParams = useSearchParams()
  const raw = on ? searchParams.get(LINEAGE_KEYS.column) : null
  const focusId = searchParams.get(LINEAGE_KEYS.focus)
  const registry = raw ? use(loadRegistry()) : null
  // Only a table.column the registry knows ever reaches a selector.
  const target = registry && resolveColumn(registry, raw)
  const ref = target ? `${target.table}.${target.column}` : null
  const element = (focusId && registry?.byId.get(focusId)) || undefined

  useEffect(() => {
    setValueRule(ref)
    if (!ref || !registry) return
    const picked = resolveColumn(registry, ref)
    if (!picked) return
    const ids = element ? [element.id] : elementsForColumn(registry, picked.table, picked.column).map((el) => el.id)
    // The destination may still be mounting after a navigation: look until it is
    // there, for two seconds at most. Bring the best match into view — inside a
    // chosen element: its tagged value, else its card, else its dot; with no
    // element chosen: any tagged value, else the first card that reads the column.
    let tries = 0
    const timer = window.setInterval(() => {
      const dot = ids.length ? visible(ids.map(anchorSelector).join(",")) : undefined
      const card = dot?.closest<HTMLElement>(LINEAGE_SCOPE)
      const best =
        (card && visible(valueSelector(ref), card)) ?? (element ? undefined : visible(valueSelector(ref))) ?? card ?? dot
      if (!best && ++tries < 20) return
      window.clearInterval(timer)
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      best?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" })
    }, 100)
    return () => window.clearInterval(timer)
  }, [ref, element, registry])

  useEffect(() => () => setValueRule(null), [])

  if (!on) return null
  // The status region is in the document for as long as the mode is on, so a
  // message that arrives later is announced. The button sits outside it, so it is
  // not re-read with every announcement.
  return (
    <div
      className={
        ref
          ? "fixed inset-x-0 bottom-4 z-50 mx-auto flex w-fit max-w-[calc(100vw-2rem)] items-center gap-3 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
          : "sr-only"
      }
    >
      <span role="status">
        {ref && (
          <>
            Highlighting <code className="font-mono font-semibold">{ref}</code>
            {element ? ` in ${element.label}` : ""}
          </>
        )}
      </span>
      {ref && (
        <button
          type="button"
          className="min-h-6 rounded-full px-2 font-medium underline"
          onClick={() => patchQuery({ [LINEAGE_KEYS.column]: null, [LINEAGE_KEYS.focus]: null })}
        >
          Clear
        </button>
      )}
    </div>
  )
}

/** Mount once, in the root layout. Driven only by ?fcol=table.column, so it works
 *  without any popover being open. */
export function LineageHighlighter() {
  return (
    <LineageBoundary>
      <Suspense fallback={null}>
        <Highlighter />
      </Suspense>
    </LineageBoundary>
  )
}
