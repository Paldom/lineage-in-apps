// Fixture rows standing in for what the app would read from serving.v_store_sales_weekly.
export const weekly = [
  { week_ending: "2026-09-12", region_name: "North", net_sales: 39800, gross_sales: 43900, units_sold: 1281, wow_pct: 1.4 },
  { week_ending: "2026-09-19", region_name: "North", net_sales: 40350, gross_sales: 44600, units_sold: 1302, wow_pct: 1.4 },
  { week_ending: "2026-09-26", region_name: "North", net_sales: 41200, gross_sales: 45100, units_sold: 1320, wow_pct: 2.1 },
  { week_ending: "2026-10-03", region_name: "North", net_sales: 43900, gross_sales: 47800, units_sold: 1404, wow_pct: 6.6 },
  { week_ending: "2026-10-10", region_name: "North", net_sales: 42100, gross_sales: 46900, units_sold: 1377, wow_pct: -4.1 },
]
// Illustrative only: there is no returns table yet. The registry says so ("mock").
export const returnsPreview = [3, 5, 4, 6, 2]
