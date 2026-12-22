import { addDaysUtc, differenceInCalendarDaysUtc } from '@/core/utils/utc-date'
import type { OdometerReading } from '@/modules/vehicles/domain/vehicle.repository'

import type { ScheduleState } from './schedule-calculator'

/** Só o uso recente do carro conta para o ritmo */
export const FORECAST_WINDOW_DAYS = 180

/** Com menos dias entre as leituras, uma viagem distorceria a média */
const MIN_SPAN_DAYS = 14

/** Previsões muito distantes não ajudam a planejar */
const MAX_FORECAST_DAYS = 3_650

export interface DrivingPace {
  kmPerDay: number
  lastReadingAt: Date
  lastOdometerKm: number
}

export interface ScheduleForecast {
  /** Dia em que o km do plano deve ser atingido; `null` quando o tempo vence antes */
  predictedDueDate: Date | null
  averageKmPerDay: number | null
}

/** Média de km por dia entre a primeira e a última leitura do período */
export function calculateDrivingPace(
  readings: OdometerReading[],
  today: Date
): DrivingPace | null {
  const since = addDaysUtc(today, -FORECAST_WINDOW_DAYS)
  const recent = readings
    .filter(({ date }) => date >= since && date <= today)
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() || a.odometerKm - b.odometerKm
    )

  const first = recent.at(0)
  const last = recent.at(-1)

  if (!first || !last) return null

  const days = differenceInCalendarDaysUtc(last.date, first.date)
  const distance = last.odometerKm - first.odometerKm

  if (days < MIN_SPAN_DAYS || distance <= 0) return null

  return {
    kmPerDay: distance / days,
    lastReadingAt: last.date,
    lastOdometerKm: last.odometerKm
  }
}

export function forecastSchedule(
  schedule: Pick<ScheduleState, 'nextDueDate' | 'nextDueOdometerKm'>,
  pace: DrivingPace | null,
  currentOdometerKm: number,
  today: Date
): ScheduleForecast {
  const { nextDueDate, nextDueOdometerKm } = schedule

  if (
    !pace ||
    nextDueOdometerKm === null ||
    nextDueOdometerKm <= currentOdometerKm
  ) {
    return { predictedDueDate: null, averageKmPerDay: null }
  }

  // O km do carro também pode ter sido editado à mão, sem data: vale como o de hoje
  const start =
    currentOdometerKm > pace.lastOdometerKm
      ? { date: today, odometerKm: currentOdometerKm }
      : { date: pace.lastReadingAt, odometerKm: pace.lastOdometerKm }
  const days = Math.ceil((nextDueOdometerKm - start.odometerKm) / pace.kmPerDay)
  const predicted = addDaysUtc(start.date, days)
  const isUseful =
    days <= MAX_FORECAST_DAYS && (!nextDueDate || predicted < nextDueDate)

  return {
    predictedDueDate: isUseful
      ? new Date(Math.max(predicted.getTime(), today.getTime()))
      : null,
    averageKmPerDay: Math.round(pace.kmPerDay)
  }
}
