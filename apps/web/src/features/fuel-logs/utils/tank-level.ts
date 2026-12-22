/** Valores do seletor do ponteiro que não são uma porcentagem */
export const TANK_LEVEL_UNKNOWN = 'UNKNOWN'
export const TANK_LEVEL_FULL = 'FULL'

const TANK_LEVEL_LABELS: Record<number, string> = {
  10: 'Reserva',
  25: '1/4',
  38: '3/8',
  50: '1/2',
  63: '5/8',
  75: '3/4',
  88: '7/8'
}

export const TANK_LEVEL_OPTIONS = [
  { value: TANK_LEVEL_UNKNOWN, label: 'Não sei' },
  ...Object.entries(TANK_LEVEL_LABELS).map(([value, label]) => ({
    value,
    label
  })),
  { value: TANK_LEVEL_FULL, label: 'Cheio (completei)' }
]

export function formatTankLevel(percent: number) {
  return TANK_LEVEL_LABELS[percent] ?? `${percent}%`
}
