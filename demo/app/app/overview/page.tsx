import { Card } from "@/components/card"
import { LineageDot } from "@/components/lineage/lineage-dot"
import { returnsPreview, weekly } from "@/lib/data"
import { discountRate } from "@/lib/kpi"

export default function Overview() {
  const latest = weekly[weekly.length - 1]
  const rate = discountRate(latest.gross_sales, latest.net_sales)
  return (
    <main className="grid gap-4 p-6 md:grid-cols-3">
      <Card title="Net sales" action={<LineageDot id="kpi-net-sales" />}>
        <p className="text-2xl font-semibold" data-lineage-col="v_store_sales_weekly.net_sales">
          {latest.net_sales.toLocaleString("en-US")}
        </p>
        <p className="text-xs text-muted-foreground" data-lineage-col="v_store_sales_weekly.wow_pct">
          {latest.wow_pct}% vs previous week
        </p>
      </Card>
      <Card title="Discount rate" action={<LineageDot id="kpi-discount-rate" />}>
        <p className="text-2xl font-semibold">{rate === null ? "—" : `${rate.toFixed(1)}%`}</p>
      </Card>
      <Card title="Returns trend" action={<LineageDot id="chart-returns" />}>
        <div className="flex h-16 items-end gap-1">
          {returnsPreview.map((v, i) => (
            <span key={i} className="w-4 bg-primary/60" style={{ height: `${v * 10}px` }} />
          ))}
        </div>
      </Card>
    </main>
  )
}
