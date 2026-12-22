import { faker } from '@faker-js/faker'
import {
  makeSchedule,
  makeSchedulePayload
} from '@test/factories/make-schedule'
import { describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'

import { MaintenanceSchedule } from './schedule.entity'

const TODAY = new Date('2026-06-01T00:00:00Z')

describe('MaintenanceSchedule entity', () => {
  const userId = faker.string.alphanumeric(32)
  const start = {
    today: new Date('2026-06-01T00:00:00Z'),
    currentOdometerKm: 42_000
  }

  describe('create()', () => {
    it('should start the cycle today at the current km by default', () => {
      const schedule = MaintenanceSchedule.create(
        userId,
        makeSchedulePayload({ intervalMonths: 6, intervalKm: 10_000 }),
        start
      )

      expect(schedule.lastExecutedAt).toEqual(start.today)
      expect(schedule.lastExecutedOdometerKm).toBe(42_000)
      expect(schedule.nextDueDate).toEqual(new Date('2026-12-01T00:00:00Z'))
      expect(schedule.nextDueOdometerKm).toBe(52_000)
      expect(schedule.alertDaysBefore).toBe(30)
      expect(schedule.alertKmBefore).toBe(500)
    })

    it('should use the informed last execution', () => {
      const schedule = MaintenanceSchedule.create(
        userId,
        makeSchedulePayload({
          intervalMonths: 12,
          intervalKm: 10_000,
          lastExecutedAt: new Date('2026-01-20T15:00:00Z'),
          lastExecutedOdometerKm: 35_000
        }),
        start
      )

      expect(schedule.nextDueDate).toEqual(new Date('2027-01-20T00:00:00Z'))
      expect(schedule.nextDueOdometerKm).toBe(45_000)
    })

    it('should drop the interval the rule does not use', () => {
      const schedule = MaintenanceSchedule.create(
        userId,
        makeSchedulePayload({
          triggerRule: 'TIME_ONLY',
          intervalMonths: 24,
          intervalKm: 10_000
        }),
        start
      )

      expect(schedule.intervalKm).toBeNull()
      expect(schedule.nextDueOdometerKm).toBeNull()
    })

    it.each([
      ['an empty title', { title: '  ' }],
      [
        'a missing interval for the rule',
        { triggerRule: 'ODOMETER_ONLY' as const, intervalKm: null }
      ],
      ['a zero interval', { intervalMonths: 0 }],
      ['a negative alert window', { alertDaysBefore: -1 }]
    ])('should reject %s', (_, override) => {
      expect(() =>
        MaintenanceSchedule.create(userId, makeSchedulePayload(override), start)
      ).toThrow(PayloadError)
    })
  })

  describe('update()', () => {
    it('should ignore undefined, keep the identity and recalculate the due', () => {
      const schedule = makeSchedule({
        lastExecutedAt: new Date('2026-01-10T00:00:00Z'),
        lastExecutedOdometerKm: 30_000
      })
      const { id, vehicleId, userId: owner, title } = schedule

      schedule.update({
        title: undefined,
        intervalKm: 5_000,
        description: null
      })

      expect(schedule.id).toBe(id)
      expect(schedule.vehicleId).toBe(vehicleId)
      expect(schedule.userId).toBe(owner)
      expect(schedule.title).toBe(title)
      expect(schedule.description).toBeNull()
      expect(schedule.nextDueOdometerKm).toBe(35_000)
    })

    it('should throw PayloadError and keep the previous state', () => {
      const schedule = makeSchedule()
      const title = schedule.title

      expect(() => schedule.update({ title: '' })).toThrow(PayloadError)
      expect(schedule.title).toBe(title)
    })
  })

  describe('registerExecution()', () => {
    it('should restart the cycle from a newer execution', () => {
      const schedule = makeSchedule({
        lastExecutedAt: new Date('2026-01-10T00:00:00Z'),
        lastExecutedOdometerKm: 30_000
      })

      expect(
        schedule.registerExecution(new Date('2026-06-15T10:00:00Z'), 39_800)
      ).toBe(true)
      expect(schedule.lastExecutedAt).toEqual(new Date('2026-06-15T00:00:00Z'))
      expect(schedule.nextDueDate).toEqual(new Date('2026-12-15T00:00:00Z'))
      expect(schedule.nextDueOdometerKm).toBe(49_800)
    })

    it('should ignore an older execution unless forced', () => {
      const schedule = makeSchedule({
        lastExecutedAt: new Date('2026-06-01T00:00:00Z'),
        lastExecutedOdometerKm: 40_000
      })

      expect(schedule.registerExecution(new Date('2026-01-01'), 30_000)).toBe(
        false
      )
      expect(schedule.lastExecutedOdometerKm).toBe(40_000)

      expect(
        schedule.registerExecution(new Date('2026-01-01'), 30_000, true)
      ).toBe(true)
      expect(schedule.lastExecutedOdometerKm).toBe(30_000)
    })
  })

  describe('evaluate()', () => {
    it('should report when the status worsened', () => {
      const schedule = makeSchedule({
        lastExecutedAt: new Date('2026-01-01T00:00:00Z'),
        lastExecutedOdometerKm: 30_000
      })
      const today = new Date('2026-02-01T00:00:00Z')

      expect(schedule.evaluate(39_600, today)).toMatchObject({
        status: 'DUE_SOON',
        changed: true,
        worsened: true
      })
      expect(schedule.alertStatus).toBe('DUE_SOON')
      expect(schedule.evaluate(39_700, today)).toMatchObject({
        changed: false,
        worsened: false
      })
      expect(schedule.evaluate(30_100, today)).toMatchObject({
        status: 'ON_TRACK',
        changed: true,
        worsened: false
      })
    })

    it('should clear the previous notice when the status worsens', () => {
      const schedule = makeSchedule({
        lastExecutedAt: new Date('2026-01-01T00:00:00Z'),
        lastExecutedOdometerKm: 30_000,
        alertStatus: 'DUE_SOON',
        lastNotifiedAt: new Date('2026-01-20T00:00:00Z')
      })

      expect(schedule.hasPendingAlert(TODAY)).toBe(false)

      schedule.evaluate(40_100, new Date('2026-02-01T00:00:00Z'))

      expect(schedule.alertStatus).toBe('OVERDUE')
      expect(schedule.lastNotifiedAt).toBeNull()
      expect(schedule.hasPendingAlert(TODAY)).toBe(true)
    })
  })

  describe('hasPendingAlert', () => {
    it('should be pending while due and never notified in this cycle', () => {
      const lastExecutedAt = new Date('2026-01-01T00:00:00Z')

      expect(
        makeSchedule({
          lastExecutedAt,
          alertStatus: 'OVERDUE'
        }).hasPendingAlert(TODAY)
      ).toBe(true)
      expect(
        makeSchedule({
          lastExecutedAt,
          alertStatus: 'OVERDUE',
          lastNotifiedAt: new Date('2025-12-01T00:00:00Z')
        }).hasPendingAlert(TODAY)
      ).toBe(true)
      expect(
        makeSchedule({
          lastExecutedAt,
          alertStatus: 'DUE_SOON',
          lastNotifiedAt: new Date('2026-02-01T00:00:00Z')
        }).hasPendingAlert(TODAY)
      ).toBe(false)
    })

    it('should not be pending when on track or paused', () => {
      expect(
        makeSchedule({ alertStatus: 'ON_TRACK' }).hasPendingAlert(TODAY)
      ).toBe(false)
      expect(
        makeSchedule({
          alertStatus: 'OVERDUE',
          isActive: false
        }).hasPendingAlert(TODAY)
      ).toBe(false)
    })
  })

  describe('reminders', () => {
    const overdue = {
      lastExecutedAt: new Date('2025-01-01T00:00:00Z'),
      alertStatus: 'OVERDUE' as const
    }
    const notifiedDaysAgo = (days: number) =>
      new Date(TODAY.getTime() - days * 86_400_000 + 11 * 3_600_000)

    it('should remind weekly only while overdue', () => {
      const pending = (days: number, alertStatus: 'OVERDUE' | 'DUE_SOON') =>
        makeSchedule({
          ...overdue,
          alertStatus,
          lastNotifiedAt: notifiedDaysAgo(days)
        }).hasPendingAlert(TODAY)

      expect(pending(6, 'OVERDUE')).toBe(false)
      expect(pending(7, 'OVERDUE')).toBe(true)
      expect(pending(30, 'DUE_SOON')).toBe(false)
    })

    it('should stay quiet while snoozed and remind when it ends', () => {
      const pending = (snoozedUntil: string) =>
        makeSchedule({
          ...overdue,
          lastNotifiedAt: notifiedDaysAgo(3),
          snoozedUntil: new Date(snoozedUntil)
        }).hasPendingAlert(TODAY)

      expect(pending('2026-06-02T00:00:00Z')).toBe(false)
      expect(pending('2026-06-01T00:00:00Z')).toBe(true)
    })

    it('should drop the snooze when the plan is executed', () => {
      const schedule = makeSchedule(overdue)
      schedule.update({ snoozedUntil: new Date('2026-07-01T10:00:00Z') })
      expect(schedule.snoozedUntil).toEqual(new Date('2026-07-01T00:00:00Z'))

      schedule.registerExecution(TODAY, 50_000)
      expect(schedule.snoozedUntil).toBeNull()
    })
  })
})
