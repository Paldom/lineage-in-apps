# Icon brief: lineage-in-apps
Assumptions: autonomous run, no clarifying questions asked. No existing brand colour. The pick between candidates belongs to the maintainer.
Product: Agent Skills that add a lineage mode to data apps — every tile shows the columns behind its number, and every column lists the tiles that show it  ·  Audience: engineers building dashboards on a serving database  ·  Category neighbors: node-and-edge graphs, branching arrows, database cylinders, magnifying glasses, family-tree org charts

## Concepts

### 1. Domino  (axis: vertical)
Depicts: a domino
Metaphor: a dashboard tile carrying its lineage dots; knock one piece and the next falls — the downstream impact of a changed column.
Gestalt device: figure-ground (pips cut out of one solid tile)
16px risk: the centre divider thins out first; keep it a wide knockout bar and limit the pips to three.
Distinct from: no nodes, edges or cylinder; the silhouette is a single upright slab, which no lineage tool wears.
Not a UI glyph: checked against dice (square, not a 1:2 slab with a divider), traffic light (no divider, three stacked lamps) and the "more" kebab menu (no body).

### 2. Nesting doll  (axis: vertical)
Depicts: a nesting doll
Metaphor: every number contains the one it came from; open the figure and its source is inside.
Gestalt device: closure (an inner doll contour implied by one cut line across the body)
16px risk: the inner contour disappears and the shape can read as a bowling pin; the waist line has to stay a full-width knockout.
Distinct from: an object with a body and a face, where the category draws abstract graphs.
Not a UI glyph: checked against the user/avatar glyph (head-and-shoulders bust, not one closed egg form) and the location pin (point at the bottom).

### 3. Thread spool  (axis: vertical)
Depicts: a thread spool
Metaphor: follow the thread back from the number to where it was wound — lineage as a line you can pull.
Gestalt device: similarity-break (even thread wraps cut from the body; one wrap in the accent tone is the traced path)
16px risk: wraps merge into a solid barrel that reads as a database cylinder; the two flanges must overhang the body clearly.
Distinct from: the cylinder cliché by its flanged, I-shaped silhouette.
Not a UI glyph: checked against the database cylinder, the hamburger menu and the text-cursor I-beam (far heavier body).

### 4. Beetroot  (axis: vertical)
Depicts: a beetroot
Metaphor: the leaves are what the user sees; the root underneath is where it comes from.
Gestalt device: continuity (leaves and taproot share one vertical line through the bulb)
16px risk: leaf stems are the thinnest part and die first; draw two broad leaves, not a spray.
Distinct from: an organic object in a field of diagrams; shares nothing with graph or cylinder silhouettes.
Not a UI glyph: checked against the location pin (inverted proportions, no leaves) and the lightbulb (leaves instead of a base, taper instead of a socket).

## Palette
Background #2A2A2E · Glyph #E8E8EA · Accent #4CB3D4 (one pip, wrap or cut line only)

## Recommendation
1. Domino — it is the only concept that is literally the product (a tile with lineage dots) and also carries the reverse direction (the cascade). Then 3. Thread spool, 2. Nesting doll, 4. Beetroot.
Next: `icon-draw` constructs candidates for the top concepts; the maintainer picks.
