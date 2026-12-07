# Variants of the default build

The bundled assets assume three things: every user of the app may see lineage, the
app's filters live in the URL, and the app is Next.js App Router. Change exactly
the piece below that does not hold. The Next.js code was compiled and run against
Next.js 16.5; the React Router note was not compiled here.

**Contents:** [Lineage for some roles only](#lineage-for-some-roles-only) ·
[The flag in storage instead of the URL](#the-flag-in-storage-instead-of-the-url) ·
[Other routers](#other-routers)

## Lineage for some roles only

The default loader imports the two JSON files lazily. That keeps them out of the
initial download, and nothing more: the chunk has a public URL and any user of the
app can fetch it. Hiding the toggle, or checking a role in a Client Component,
changes what is drawn and not what is delivered.

When table names, formulas or code paths are for some roles only, or the app is
public:

1. Keep `elements.json` and `columns.json` out of every client import. Only server
   code reads them.
2. Serve them from an endpoint that checks the session on every request and
   forbids shared caching:

   ```ts
   // app/api/lineage/route.ts
   import { NextResponse } from "next/server"
   import { getSession } from "@/lib/auth" // the app's own session lookup
   import columns from "@/lib/lineage/columns.json"
   import elements from "@/lib/lineage/elements.json"

   export async function GET() {
     const session = await getSession()
     if (session?.role !== "analyst") return new NextResponse(null, { status: 403 })
     return NextResponse.json(
       { elements: elements.elements, tables: columns.tables },
       { headers: { "Cache-Control": "private, no-store" } }
     )
   }
   ```

   The handler must read the session from the request (cookies or headers), so
   that it runs per request. Confirm in the build output that the route is listed
   as dynamic.
3. Replace the body of `loadRegistry()` in `lib/lineage/registry.ts` — nothing
   else changes, because every component already awaits it under Suspense, and
   only after hydration, so the relative URL is never fetched on the server:

   ```ts
   export function loadRegistry(): Promise<Registry> {
     cached ??= fetch("/api/lineage", { credentials: "same-origin", cache: "no-store" })
       .then(async (res) => {
         // 401/403: this user gets no lineage. An empty registry renders no dots.
         const data: { elements: LineageElement[]; tables: Record<string, LineageTable> } = res.ok
           ? await res.json()
           : { elements: [], tables: {} }
         return buildRegistry(data.elements, data.tables)
       })
       .catch((error) => {
         cached = undefined
         throw error
       })
     return cached
   }
   ```

4. Call `resetRegistry()` wherever the app signs a user in or out without a full
   page load. The loaded registry is kept for the life of the page; without the
   reset, the next user of the same tab sees the previous user's lineage.
5. Render the toggle from a Server Component only for the allowed roles, so nobody
   else is offered a mode that shows nothing.
6. If different roles may see different tables, filter **both** lists on the
   server to an allow-list: an element entry names its tables, columns, formula
   and code path too. Never send everything and hide part of it.

Measured on the reference build: no cookie → 403, viewer → 403, analyst → 200 with
`cache-control: private, no-store`.

## The flag in storage instead of the URL

Use this when the app has no URL-backed filters and no helper that rebuilds links
with the current query. The flag then survives navigation without touching any
link. Replace `useLineageMode` in `lineage-mode.tsx`; the toggle, the dot and the
`focus` / `fcol` targets stay as they are.

```tsx
"use client"

import { useCallback, useSyncExternalStore } from "react"

const KEY = "lineage-mode"
const listeners = new Set<() => void>()
let memory = false // used when storage is blocked (private mode, strict settings)

function read() {
  try {
    return localStorage.getItem(KEY) === "1"
  } catch {
    return memory
  }
}

function write(on: boolean) {
  memory = on
  try {
    if (on) localStorage.setItem(KEY, "1")
    else localStorage.removeItem(KEY)
  } catch {
    // storage unavailable: the in-memory value carries the session
  }
  listeners.forEach((notify) => notify())
}

// A deep link wins once: ?lineage=1 or ?lineage=0 sets the state and is then
// removed from the address bar, so a later reload does not undo the user's toggle.
if (typeof window !== "undefined") {
  const url = new URL(window.location.href)
  const asked = url.searchParams.get("lineage")
  if (asked === "1" || asked === "0") {
    write(asked === "1")
    url.searchParams.delete("lineage")
    window.history.replaceState(null, "", url)
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  window.addEventListener("storage", notify) // other tabs
  return () => {
    listeners.delete(notify)
    window.removeEventListener("storage", notify)
  }
}

export function useLineageMode() {
  // Server snapshot is "off": the server never renders lineage, so hydration matches.
  const on = useSyncExternalStore(subscribe, read, () => false)
  const setOn = useCallback((next: boolean) => {
    write(next)
    if (!next) {
      const url = new URL(window.location.href)
      url.searchParams.delete("focus")
      url.searchParams.delete("fcol")
      window.history.replaceState(null, "", url)
    }
  }, [])
  return { on, setOn } as const
}
```

Rules that go with it:

- One key, chosen once. Renaming it later needs a migration read.
- The server renders "off". Reading storage during render instead produces a
  hydration mismatch.
- Storage can throw (private mode, blocked cookies). Every access is wrapped, and
  the mode still works for the session from memory.
- The schema browser's click-through links still carry `lineage=1`; with this
  variant that is the deep link, consumed on load.

## Other routers

- **React Router** (v7 and v8): `const [searchParams, setSearchParams] =
  useSearchParams()` from `react-router`. Write with
  `setSearchParams(next, { replace: true, preventScrollReset: true })`. There is
  no Suspense requirement. A search-param change re-runs the route's loaders
  unless its `shouldRevalidate` says otherwise; return false there when only
  `lineage`, `focus` or `fcol` changed.
- **An app with its own URL-state hook** (nuqs or home-grown): build
  `useLineageMode` on that hook and add `lineage` to whatever list the app uses to
  carry filters across navigation. In the App Router a nuqs hook still needs the
  Suspense boundary.
- **Not React**: the contract carries over — the registry files, the three query
  keys, the `data-lineage-anchor` and `data-lineage-col` attributes — the
  components do not.

## Sources

- Next.js data security — <https://nextjs.org/docs/app/guides/data-security>
- Next.js route handlers — <https://nextjs.org/docs/app/api-reference/file-conventions/route>
- `useSyncExternalStore` — <https://react.dev/reference/react/useSyncExternalStore>
- React Router `useSearchParams` — <https://reactrouter.com/api/hooks/useSearchParams>
- React Router `shouldRevalidate` — <https://reactrouter.com/start/framework/route-module#shouldrevalidate>
- nuqs adapters and Suspense note — <https://nuqs.dev/docs/adapters>, <https://nuqs.dev/docs/troubleshooting>
