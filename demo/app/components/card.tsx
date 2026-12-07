import type { ReactNode } from "react"

export function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div data-slot="card" className="rounded-xl border bg-card p-4 text-card-foreground">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-muted-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  )
}
