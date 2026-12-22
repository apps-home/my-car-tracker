import { formatDate, todayDateInputValue } from '@/shared/utils/format-date'

import type {
  Schedule,
  ScheduleAlertStatus,
  ScheduleTriggerRule
} from '../api/types'

export const TRIGGER_RULE_LABELS: Record<ScheduleTriggerRule, string> = {
  WHICHEVER_COMES_FIRST: 'Tempo ou km (o que vencer primeiro)',
  TIME_ONLY: 'Só tempo',
  ODOMETER_ONLY: 'Só quilometragem'
}

export const ALERT_STATUS_LABELS: Record<ScheduleAlertStatus, string> = {
  ON_TRACK: 'Em dia',
  DUE_SOON: 'Próximo',
  OVERDUE: 'Vencido'
}

function plural(value: number, singular: string, pluralForm: string) {
  return `${value.toLocaleString('pt-BR')} ${value === 1 ? singular : pluralForm}`
}

/** "Faltam 18 dias ou 420 km", "Vencido há 12 dias", "Vence hoje" */
export function describeDue({
  alertStatus,
  daysRemaining,
  kmRemaining
}: {
  alertStatus: ScheduleAlertStatus
  daysRemaining: number | null
  kmRemaining: number | null
}): string {
  if (alertStatus === 'OVERDUE') {
    if (daysRemaining !== null && daysRemaining < 0) {
      return `Vencido há ${plural(-daysRemaining, 'dia', 'dias')}`
    }

    if (kmRemaining !== null && kmRemaining <= 0) {
      return kmRemaining === 0
        ? 'Vencido por km'
        : `Vencido por km (passou ${plural(-kmRemaining, 'km', 'km')})`
    }
  }

  if (daysRemaining === 0) return 'Vence hoje'

  const parts = [
    daysRemaining !== null && plural(daysRemaining, 'dia', 'dias'),
    kmRemaining !== null && plural(kmRemaining, 'km', 'km')
  ].filter(Boolean)

  return `Faltam ${parts.join(' ou ')}`
}

const FORECAST_DAY_PRECISION_MS = 45 * 24 * 60 * 60 * 1000

/** "Deve vencer por volta de março de 2027 (35 km/dia)"; perto, mostra o dia */
export function describeForecast({
  predictedDueDate,
  averageKmPerDay
}: Pick<Schedule, 'predictedDueDate' | 'averageKmPerDay'>): string | null {
  if (!predictedDueDate) return null

  const date = new Date(predictedDueDate)
  const when =
    date.getTime() - Date.now() <= FORECAST_DAY_PRECISION_MS
      ? formatDate(date)
      : new Intl.DateTimeFormat('pt-BR', {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC'
        }).format(date)

  return `Deve vencer por volta de ${when}${averageKmPerDay ? ` (${averageKmPerDay.toLocaleString('pt-BR')} km/dia)` : ''}`
}

/** Dia até quando os avisos estão adiados; `null` se não há adiamento valendo */
export function activeSnooze(schedule: Schedule): string | null {
  if (schedule.alertStatus === 'ON_TRACK' || !schedule.snoozedUntil) return null

  return schedule.snoozedUntil.slice(0, 10) > todayDateInputValue()
    ? schedule.snoozedUntil
    : null
}

export function describeInterval({
  intervalMonths,
  intervalKm
}: {
  intervalMonths: number | null
  intervalKm: number | null
}) {
  return [
    intervalMonths &&
      (intervalMonths % 12 === 0
        ? plural(intervalMonths / 12, 'ano', 'anos')
        : plural(intervalMonths, 'mês', 'meses')),
    intervalKm && plural(intervalKm, 'km', 'km')
  ]
    .filter(Boolean)
    .join(' ou ')
}

const STATUS_RANK: Record<ScheduleAlertStatus, number> = {
  OVERDUE: 0,
  DUE_SOON: 1,
  ON_TRACK: 2
}

const AVERAGE_DAYS_PER_MONTH = 30.44

/** Fração do intervalo já consumida (0 a 1+), pelo critério mais adiantado: tempo ou km */
function consumedRatio(schedule: Schedule): number {
  const ratios: number[] = []

  if (schedule.intervalMonths && schedule.daysRemaining !== null) {
    const totalDays = schedule.intervalMonths * AVERAGE_DAYS_PER_MONTH
    ratios.push(1 - schedule.daysRemaining / totalDays)
  }

  if (schedule.intervalKm && schedule.kmRemaining !== null) {
    ratios.push(1 - schedule.kmRemaining / schedule.intervalKm)
  }

  return ratios.length ? Math.max(...ratios) : 0
}

/** Vencidos primeiro, depois os próximos e os em dia; dentro do status, o mais adiantado primeiro */
export function sortByUrgency(schedules: Schedule[]): Schedule[] {
  return [...schedules].sort(
    (a, b) =>
      STATUS_RANK[a.alertStatus] - STATUS_RANK[b.alertStatus] ||
      consumedRatio(b) - consumedRatio(a)
  )
}
