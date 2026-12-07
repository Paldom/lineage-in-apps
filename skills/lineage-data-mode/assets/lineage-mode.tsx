"use client"

import { Component, Suspense, useCallback, useSyncExternalStore, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"

/** Query keys owned by lineage mode. `focus` and `fcol` are one-shot click-through targets. */
export const LINEAGE_KEYS = { mode: "lineage", focus: "focus", column: "fcol" } as const

/** Rewrite the current query string in place, keeping the path and the hash.
 *  Call from event handlers and effects only. History API on purpose: Next.js
 *  syncs useSearchParams from replaceState, while router.replace would re-run the
 *  page's Server Components on every flip. The state argument stays null: Next
 *  treats a state object that carries its own marker as an internal call and
 *  skips the sync. */
export function patchQuery(patch: Record<string, string | null>) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) url.searchParams.delete(key)
    else url.searchParams.set(key, value)
  }
  window.history.replaceState(null, "", url)
}

const noop = () => () => {}

/** The one place the flag is read. Every caller must render under a <Suspense>
 *  boundary: useSearchParams outside one fails `next build` on prerendered routes
 *  (and works in `next dev`, which is why it gets missed). The flag is false
 *  until the page has hydrated, so the server never renders lineage, on static
 *  and dynamic routes alike. */
export function useLineageMode() {
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  const on = useSearchParams().get(LINEAGE_KEYS.mode) === "1" && hydrated
  const setOn = useCallback((next: boolean) => {
    patchQuery(
      next
        ? { [LINEAGE_KEYS.mode]: "1" }
        : { [LINEAGE_KEYS.mode]: null, [LINEAGE_KEYS.focus]: null, [LINEAGE_KEYS.column]: null }
    )
  }, [])
  return { on, setOn } as const
}

/** `href` with the flag added, before any #fragment. Only app-relative hrefs are
 *  touched. A pure function: call useLineageMode once and map links through it. */
export function withLineage(href: string, on: boolean): string {
  if (!on || !href.startsWith("/") || href.startsWith("//")) return href
  const url = new URL(href, "http://app.invalid")
  url.searchParams.set(LINEAGE_KEYS.mode, "1")
  return url.pathname + url.search + url.hash
}

type LinkProps = Omit<ComponentProps<typeof Link>, "href"> & { href: string }

function CarriedLink({ href, ...props }: LinkProps) {
  return <Link href={withLineage(href, useLineageMode().on)} {...props} />
}

/** A next/link that keeps the mode on across pages. <Link> does not carry the
 *  current query string, so plain links switch the mode off on every navigation.
 *  The fallback is the same link without the flag. */
export function LineageLink(props: LinkProps) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <CarriedLink {...props} />
    </Suspense>
  )
}

/** Lineage is an overlay: if it fails — a registry that cannot be loaded, a
 *  malformed entry — it renders nothing and the page underneath stays up. */
export class LineageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    if (process.env.NODE_ENV !== "production") console.warn("lineage:", error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function ToggleButton({ on, onToggle }: { on: boolean; onToggle?: () => void }) {
  return (
    // A toggle button: state on aria-pressed, label constant. The switch is drawn
    // with spans — a real Switch inside a <button> is invalid HTML.
    <button
      type="button"
      aria-pressed={on}
      disabled={!onToggle}
      onClick={onToggle}
      className="inline-flex min-h-6 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium text-muted-foreground aria-pressed:text-foreground"
    >
      Data mode
      <span
        aria-hidden
        className={`flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${on ? "bg-primary" : "bg-input"}`}
      >
        <span className={`size-3 rounded-full bg-background transition-transform ${on ? "translate-x-3" : ""}`} />
      </span>
    </button>
  )
}

function LiveToggle() {
  const { on, setOn } = useLineageMode()
  return <ToggleButton on={on} onToggle={() => setOn(!on)} />
}

/** Mount once, in the row that is on every page. The fallback is the same button,
 *  off and disabled, so the prerendered HTML reserves its space. */
export function LineageModeToggle() {
  return (
    <Suspense fallback={<ToggleButton on={false} />}>
      <LiveToggle />
    </Suspense>
  )
}
