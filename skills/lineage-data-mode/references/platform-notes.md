# Platform facts the components depend on

Checked against the linked documentation on 2026-12-04, and exercised in a
production build of Next.js 16.5 with React 19.3 in headless Chromium, once on
Base UI 1.9 and once on Radix 1.8. Versions move: when the project pins something
else, read the docs it ships (`node_modules/next/dist/docs/` from Next.js 16 on)
before trusting a line below.

**Contents:** [Reading the URL in Next.js](#reading-the-url-in-nextjs) ·
[Writing the URL](#writing-the-url) · [Popover and dialog primitives](#popover-and-dialog-primitives) ·
[Kept-alive routes](#kept-alive-routes) · [Accessibility](#accessibility) · [Sources](#sources)

## Reading the URL in Next.js

- A Client Component that calls `useSearchParams()` must sit under a `<Suspense>`
  boundary on any prerendered route. Without one the production build fails. In
  `next dev` routes render on demand, so the missing boundary goes unnoticed.
- The error text depends on configuration. Default: "Missing Suspense boundary
  with useSearchParams". With `cacheComponents: true`, which `create-next-app`
  enables in 16.5: "Next.js encountered URL data `useSearchParams()` in a Client
  Component outside of `<Suspense>`".
- Everything between the hook and the nearest boundary is rendered on the client
  only. A provider that calls the hook and wraps `{children}` therefore takes the
  whole page out of the prerendered HTML. Put the boundary around the smallest
  leaf: each dot, the toggle, the highlighter.
- With `cacheComponents`, `usePathname()` and `useParams()` can need a boundary
  too, on routes whose dynamic segments are not covered by `generateStaticParams`.
- If the app also has a `pages/` directory, `useSearchParams()` can return `null`.

## Writing the URL

- `window.history.replaceState` and `pushState` are integrated with the Next.js
  router: `useSearchParams` and `usePathname` update after the call. Nothing is
  requested from the server.
- Pass `null` as the state, as the Next.js documentation does. The router keeps
  its own object in `history.state` with a marker field, and its patched
  `replaceState` treats any state carrying that marker as one of its own calls and
  skips the sync (read in `next/dist/client/components/app-router.js`, 16.5).
  Handing `history.state` back therefore changes the address bar and leaves
  `useSearchParams` stale.
- `router.replace(url)` re-renders the page's Server Components with the new
  `searchParams`. For a flag only the client reads, that is a wasted round trip on
  every flip.
- `router.push(href, { scroll: false })` and the same option on `replace` skip the
  scroll that normally follows a navigation.
- `<Link href>` is the whole destination. The current query string is not carried
  over, so a URL-backed flag is dropped by every plain link.
- Read `window.location` inside event handlers rather than calling the hooks
  there; the hooks are for rendering.

## Popover and dialog primitives

New shadcn/ui projects are built on Base UI since July 2026; older ones, and those
created with `-b radix`, are on Radix. Tell them apart by the import in
`components/ui/popover.tsx`: `@base-ui/react/...` or `radix-ui` / `@radix-ui/...`.

| | Radix | Base UI |
| --- | --- | --- |
| Compose the trigger with your own element | `asChild` | `render={<button />}` |
| Open state | `open`, `onOpenChange(open)` | `open`, `onOpenChange(open, details)` |
| State attribute | `data-state="open"` | `data-open`, `data-popup-open` on the trigger |
| Focus on close | `onCloseAutoFocus` | `finalFocus` |
| Switch markup | `<button role="switch">` | `<span role="switch">` plus a hidden input |

The bundled dot passes its attributes straight to the trigger and uses neither
`asChild` nor `render`, so the same file compiles on both.

**The focus-return race is Radix behaviour.** A Radix dialog returns focus to its
trigger as it closes, and a Radix popover closes when focus lands outside it. A
popover opened in the same tick as a dialog closing was measured to close at once
on Radix (0 ms delay: closed; 350 ms: open). Base UI did not show it. The deferral
in the dot costs nothing where it is not needed.

**CSS `zoom` on the page displaces popovers.** With `html { zoom: 2 }`, which
some screen recorders and kiosk setups apply, the popover of a dot at x≈600 was
drawn near x≈835, partly off screen. Record and test at zoom 1.

## Kept-alive routes

With `cacheComponents`, Next.js keeps recently visited routes in the DOM, hidden.
`document.querySelector` and CSS selectors match those hidden nodes: on a page
with one dot, four `[data-lineage-anchor]` nodes were present after one
navigation. Any code that picks a node to scroll to or focus must filter for
visibility. `Element.checkVisibility()` does that; with no options it only
rejects `display: none`, so the bundled `isOnScreen` helper also passes
`checkOpacity` and `checkVisibilityCSS`. Safari has the method from 17.4, and
Next.js supports Safari from 16.4, so the helper falls back to
`getClientRects().length > 0`.

## Accessibility

- A toggle button carries its state in `aria-pressed` and keeps the same label in
  both states. A switch is `role="switch"` with `aria-checked`. Do not put one
  inside the other.
- A `<button>` may not contain interactive content, and an `<a>` may not contain a
  `<button>`. React 19 reports button-in-button as a hydration error; other
  invalid nestings are not reported at all.
- A popover is a dialog and needs a name of its own: the trigger's `aria-label`
  does not label the popup. The bundled card points `aria-labelledby` at its
  title.
- Target size: the interactive area must be at least 24 by 24 CSS pixels (WCAG 2.2
  SC 2.5.8). Padding counts; the glyph does not have to be that large.
- Content that appears on hover must be dismissible, hoverable and persistent (SC
  1.4.13), and hover never fires on touch. Hover cards in both primitive libraries
  are documented as enhancements for sighted pointer users, so lineage goes in a
  click popover.

## Sources

- `useSearchParams` — <https://nextjs.org/docs/app/api-reference/functions/use-search-params>
- Missing Suspense boundary — <https://nextjs.org/docs/messages/missing-suspense-with-csr-bailout>
- URL data outside Suspense — <https://nextjs.org/docs/messages/blocking-prerender-client-hook>
- `cacheComponents` — <https://nextjs.org/docs/app/api-reference/config/next-config-js/cacheComponents>
- Native History API in Next.js — <https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api>
- `useRouter` — <https://nextjs.org/docs/app/api-reference/functions/use-router>
- Preserving UI state across navigations — <https://nextjs.org/docs/app/guides/preserving-ui-state>
- shadcn/ui Base UI default — <https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default>
- Radix Popover — <https://www.radix-ui.com/primitives/docs/components/popover>
- Radix Dialog — <https://www.radix-ui.com/primitives/docs/components/dialog>
- Base UI Popover — <https://base-ui.com/react/components/popover>
- Base UI Dialog — <https://base-ui.com/react/components/dialog>
- `Element.checkVisibility()` — <https://developer.mozilla.org/en-US/docs/Web/API/Element/checkVisibility>
- Safari 17.4 features — <https://webkit.org/blog/15063/webkit-features-in-safari-17-4/>
- Next.js supported browsers — <https://nextjs.org/docs/architecture/supported-browsers>
- ARIA button pattern — <https://www.w3.org/WAI/ARIA/apg/patterns/button/>
- ARIA switch pattern — <https://www.w3.org/WAI/ARIA/apg/patterns/switch/>
- HTML `button` content model — <https://html.spec.whatwg.org/multipage/form-elements.html#the-button-element>
- WCAG 2.2 target size — <https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html>
- WCAG 2.2 content on hover or focus — <https://www.w3.org/WAI/WCAG22/Understanding/content-on-hover-or-focus.html>
