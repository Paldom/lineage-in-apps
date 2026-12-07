import type { ReactNode } from "react"
import { FilterBar } from "@/components/filter-bar"
import { LineageHighlighter } from "@/components/lineage/lineage-highlighter"
import "./globals.css"

export const metadata = { title: "Store dashboard — lineage demo" }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <FilterBar />
        {children}
        <LineageHighlighter />
      </body>
    </html>
  )
}
