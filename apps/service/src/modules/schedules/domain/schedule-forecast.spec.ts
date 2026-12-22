import { describe, expect, it } from 'vitest'

import { calculateDrivingPace, forecastSchedule } from './schedule-forecast'

const day = (value: string) => new Date(`${value}T00:00:00Z`)
const reading = (date: string, odometerKm: number) => ({
  vehicleId: 'vehicle',
  date: day(date),
  odometerKm
})

describe('schedule forecast', () => {
  const today = day('2026-06-30')
  const pace = calculateDrivingPace(
    [reading('2026-06-20', 42_000), reading('2026-05-01', 40_000)],
    today
  )

  it('should average the km per day between the first and last readings', () => {
    expect(pace).toEqual({
      kmPerDay: 40,
      lastReadingAt: day('2026-06-20'),
      lastOdometerKm: 42_000
    })
  })

  it('should ignore old and future readings and too short periods', () => {
    expect(
      calculateDrivingPace(
        [
          reading('2025-01-01', 10_000),
          reading('2026-06-15', 41_000),
          reading('2026-06-20', 42_000),
          reading('2026-12-01', 50_000)
        ],
        today
      )
    ).toBeNull()
    expect(calculateDrivingPace([], today)).toBeNull()
  })

  it('should predict from the last reading', () => {
    expect(
      forecastSchedule(
        { nextDueDate: null, nextDueOdometerKm: 44_000 },
        pace,
        42_000,
        today
      )
    ).toEqual({ predictedDueDate: day('2026-08-09'), averageKmPerDay: 40 })
  })

  it('should start today when the vehicle km is ahead of the readings', () => {
    expect(
      forecastSchedule(
        { nextDueDate: null, nextDueOdometerKm: 44_000 },
        pace,
        43_600,
        today
      ).predictedDueDate
    ).toEqual(day('2026-07-10'))
  })

  it('should never predict a past day', () => {
    expect(
      forecastSchedule(
        { nextDueDate: null, nextDueOdometerKm: 42_100 },
        pace,
        42_000,
        today
      ).predictedDueDate
    ).toEqual(today)
  })

  it('should not predict when time comes first, when overdue or without a pace', () => {
    const due = { nextDueDate: day('2026-07-15'), nextDueOdometerKm: 44_000 }

    expect(
      forecastSchedule(due, pace, 42_000, today).predictedDueDate
    ).toBeNull()
    expect(
      forecastSchedule(due, pace, 44_000, today).predictedDueDate
    ).toBeNull()
    expect(
      forecastSchedule(due, null, 42_000, today).predictedDueDate
    ).toBeNull()
  })
})
