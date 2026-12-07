/** Share of gross sales given away as discounts and returns, in percent. */
export function discountRate(gross: number, net: number): number | null {
  return gross === 0 ? null : ((gross - net) / gross) * 100
}
