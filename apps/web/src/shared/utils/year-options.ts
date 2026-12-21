export const ALL_YEARS = 'all'

/**
 * "Todos", `ahead` anos futuros (despesas e manutenções aceitam data futura,
 * como o IPVA do ano que vem) e os últimos `count` anos, do mais novo para trás
 */
export function yearOptions(count = 6, ahead = 2) {
  const newest = new Date().getFullYear() + ahead

  return [
    { value: ALL_YEARS, label: 'Todos os anos' },
    ...Array.from({ length: count + ahead }, (_, index) => {
      const year = String(newest - index)
      return { value: year, label: year }
    })
  ]
}

export function parseYear(value: string): number | undefined {
  return value === ALL_YEARS ? undefined : Number(value)
}
