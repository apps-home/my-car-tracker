import { MONTH_NAMES } from './month-names'

export const ALL_MONTHS = 'all'

/** "Todos os meses" e os 12 meses do ano (valor 1 a 12) */
export function monthOptions() {
  return [
    { value: ALL_MONTHS, label: 'Todos os meses' },
    ...MONTH_NAMES.map((label, index) => ({ value: String(index + 1), label }))
  ]
}

export function parseMonth(value: string): number | undefined {
  return value === ALL_MONTHS ? undefined : Number(value)
}
