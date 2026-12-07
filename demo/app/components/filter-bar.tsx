import { LineageLink, LineageModeToggle } from "@/components/lineage/lineage-mode"
import { SchemaBrowser } from "@/components/lineage/schema-browser"

export function FilterBar() {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-4 border-b bg-background px-6 py-3 text-sm">
      <LineageLink href="/overview">Overview</LineageLink>
      <LineageLink href="/trends">Trends</LineageLink>
      <span className="ml-auto" />
      <SchemaBrowser />
      <LineageModeToggle />
    </header>
  )
}
