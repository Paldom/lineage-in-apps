import { Card } from "@/components/card"
import { LineageDot } from "@/components/lineage/lineage-dot"
import { weekly } from "@/lib/data"

export default function Trends() {
  return (
    <main className="p-6">
      <Card title="Weekly sales" action={<LineageDot id="table-weekly-sales" />}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th>Week ending</th>
              <th data-lineage-col="v_store_sales_weekly.net_sales">Net sales</th>
              <th>Units</th>
              <th>WoW %</th>
            </tr>
          </thead>
          <tbody>
            {weekly.map((row) => (
              <tr key={row.week_ending}>
                <td>{row.week_ending}</td>
                <td data-lineage-col="v_store_sales_weekly.net_sales">{row.net_sales.toLocaleString("en-US")}</td>
                <td>{row.units_sold}</td>
                <td>{row.wow_pct}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </main>
  )
}
