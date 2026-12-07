# Why the reverse lookup is built this way

Facts checked against the linked documentation on 2026-12-04. Behaviour marked
"measured" was observed in headless Chromium against a production build of
Next.js 16.5, on both Base UI 1.9 and Radix 1.8.

**Contents:** [The highlight is a rule](#the-highlight-is-a-rule) ·
[What reaches a selector](#what-reaches-a-selector) · [Three tiers](#three-tiers) ·
[Announcing and stopping](#announcing-and-stopping) ·
[What other tools do](#what-other-tools-do) · [Sources](#sources)

## The highlight is a rule

React's guidance is to avoid changing DOM nodes it manages. A class added with
`classList.add` is lost when the node's `className` prop changes or the node is
created again — a keyed list re-rendering, a Suspense boundary swapping, a
virtualised row scrolling back in. Rows that mount after the highlight was applied
never get it at all.

A stylesheet rule has none of these problems: the browser matches it against
whatever is in the document at any moment. The tagged nodes only carry a plain
`data-lineage-col` attribute that React itself renders.

The rule lives in a constructed stylesheet:

```ts
const sheet = new CSSStyleSheet()
document.adoptedStyleSheets.push(sheet)
sheet.replaceSync(`[data-lineage-col~="…"]{outline:3px solid var(--lineage-accent)}`)
```

- `adoptedStyleSheets` is Baseline, available in all major browsers since March
  2023.
- A Content Security Policy without `'unsafe-inline'` blocks injected `<style>`
  elements unless they carry a nonce or hash. Rules inserted through the CSSOM are
  not blocked by any current browser, so the constructed sheet needs no nonce.
- `[attr~="value"]` matches one whole word in a space-separated list, so one node
  can be tagged with several columns.
- `:has()` is Baseline (all major browsers since December 2023). An unsupported
  `:has()` invalidates the entire selector list it sits in, so keep fallbacks in
  separate rules.

## What reaches a selector

`?fcol=` and `?focus=` come from the address bar. Before either is used:

1. `fcol` must split into a table and a column that exist in `columns.json`;
   `focus` must be an id in `elements.json`. Anything else is ignored — no
   highlight, no banner text, no error.
2. The accepted value still goes through `CSS.escape()` before it is placed in a
   selector.

Measured with a hostile value (`x"]{} body{display:none} [a="`): no rule was
created, the page stayed visible and the banner stayed empty. The registry lookup
is what makes the banner safe to show: it only ever prints names the project
itself wrote.

Column references are `table.column`. A bare column name is ambiguous as soon as
two tables share one.

## Three tiers

Only some values are tagged in the DOM, and a click on any column must still show
something.

| Tier | Selector | Shown as |
| --- | --- | --- |
| 1. exact value | `[data-lineage-col~="table.column"]` | solid outline and a wash |
| 2. card | the widget container that holds a beaconed dot | dashed ring, dropped where tier 1 matched inside |
| 3. dot | the element's own dot | filled, pulsing a few times |

Tier 3 is the floor: the dot always exists. For a table with several columns,
tier 1 is the only one that says which column was meant, so table header cells
must be tagged.

Routes kept alive by the framework stay in the document, hidden. A selector
matches them too. Styling a hidden node is harmless, but scrolling to one does
nothing, so the node to scroll to is the first match that is on screen.
`checkVisibility()` answers that, and with no options it only rejects
`display: none`; pass `checkOpacity` and `checkVisibilityCSS` as well. Safari
gained the method in 17.4, later than the oldest Safari Next.js supports, so fall
back to `getClientRects().length > 0` when it is missing.

The ring rule excludes outer scopes with
`:not(:has(<scope> [data-lineage-beacon]))`. `:has()` cannot contain another
`:has()`, but a compound selector inside it is fine. Measured with the page shell
marked as a card: the shell stayed unoutlined and only the card that holds the
beaconed dot got the ring.

The rule that removes the ring where an exact value is lit carries `!important`:
the nearest-scope selector is more specific than it.

## Announcing and stopping

- The message is a `role="status"` region: polite, read without moving focus. The
  region must be in the document before text is put into it, or it is not
  announced. It is atomic, so a button inside it would be re-read with every
  change; the Clear button sits beside it.
- WCAG 2.2 SC 2.2.2 (Level A) covers motion that starts by itself, lasts longer
  than five seconds and sits beside other content: it needs a way to stop it. The
  pulse here runs four times and ends in under five seconds, and Clear removes the
  whole highlight.
- `prefers-reduced-motion: reduce` turns the pulse off and makes scrolling
  instant. `scrollIntoView({ behavior: "smooth" })` does not consult the
  preference by itself.

## What other tools do

The pattern has precedent, which helps when a stakeholder asks why it works this
way:

- Tableau: choosing a column in its lineage pane filters the list to what depends
  on that column downstream, and the pane warns when custom SQL leaves the picture
  incomplete.
- Qlik names the direction: lineage is upstream of a base node, impact analysis is
  downstream.
- DataHub defaults a lineage view to one hop and offers one, two or more as a
  filter; its own writing says a graph with every column of every table as a node
  is unreadable.
- A study of dashboard provenance reports that fewer than a quarter of dashboards
  say anything about their sources.

None of the products surveyed annotates every element of a page at once, and none
of the open-source examples found offers the column → elements direction.

## Sources

- React, manipulating the DOM with refs — <https://react.dev/learn/manipulating-the-dom-with-refs#best-practices-for-dom-manipulation-with-refs>
- `Document.adoptedStyleSheets` — <https://developer.mozilla.org/en-US/docs/Web/API/Document/adoptedStyleSheets>
- CSP `style-src` — <https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/style-src>
- Attribute selectors — <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/Attribute_selectors>
- `:has()` — <https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:has>
- `CSS.escape()` — <https://developer.mozilla.org/en-US/docs/Web/API/CSS/escape_static>
- `Element.checkVisibility()` — <https://developer.mozilla.org/en-US/docs/Web/API/Element/checkVisibility>
- Safari 17.4 features — <https://webkit.org/blog/15063/webkit-features-in-safari-17-4/>
- Next.js supported browsers — <https://nextjs.org/docs/architecture/supported-browsers>
- Preserving UI state across navigations (hidden routes) — <https://nextjs.org/docs/app/guides/preserving-ui-state>
- ARIA `status` role — <https://www.w3.org/TR/wai-aria-1.2/#status>
- Technique ARIA22 — <https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA22>
- WCAG 2.2 pause, stop, hide — <https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html>
- `Element.scrollIntoView()` — <https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollIntoView>
- Tableau Help, "Use Lineage for Impact Analysis" (help.tableau.com, Tableau Cloud)
- Qlik lineage — <https://help.qlik.com/en-US/cloud-services/Subsystems/Hub/Content/Sense_Hub/Catalog/lineage.htm>
- DataHub on column-level lineage — <https://datahub.com/blog/column-level-lineage-comes-to-datahub/>
- Jarske et al., "Modeling the Dashboard Provenance" — <https://arxiv.org/abs/2308.06788>
