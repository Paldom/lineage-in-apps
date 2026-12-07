// Copies the lineage components out of the skills, so the demo always runs the
// code the skills ship. The copies are gitignored; edit the assets, not these.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"

const skills = new URL("../../skills/", import.meta.url)
const copies = [
  ["lineage-registry/assets/registry.ts", "lib/lineage/registry.ts"],
  ["lineage-data-mode/assets/lineage-mode.tsx", "components/lineage/lineage-mode.tsx"],
  ["lineage-data-mode/assets/lineage-dot.tsx", "components/lineage/lineage-dot.tsx"],
  ["lineage-data-mode/assets/schema-browser.tsx", "components/lineage/schema-browser.tsx"],
  ["lineage-data-mode/assets/lineage-highlighter.tsx", "components/lineage/lineage-highlighter.tsx"],
]
mkdirSync("components/lineage", { recursive: true })
for (const [from, to] of copies) copyFileSync(new URL(from, skills), to)

const css = ["lineage-data-mode/assets/lineage.css"]
writeFileSync("app/lineage.css", css.map((file) => readFileSync(new URL(file, skills), "utf8")).join("\n"))
console.log(`synced ${copies.length} components and ${css.length} stylesheet(s) from skills/`)
