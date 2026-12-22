import { todayDateInputValue } from '@/shared/utils/format-date'

const DAY_MS = 24 * 60 * 60 * 1000

/** Dias até o vencimento, no dia de calendário do usuário; negativo = vencida */
export function daysUntil(date: string) {
  const today = new Date(`${todayDateInputValue()}T00:00:00Z`).getTime()

  return Math.round((new Date(date).getTime() - today) / DAY_MS)
}

/** "Vence hoje", "Vence em 5 dias", "Venceu há 2 dias" */
export function describeDueDate(date: string) {
  const days = daysUntil(date)

  if (days === 0) return 'Vence hoje'

  const count = Math.abs(days)
  const text = `${count.toLocaleString('pt-BR')} ${count === 1 ? 'dia' : 'dias'}`

  return days > 0 ? `Vence em ${text}` : `Venceu há ${text}`
}
