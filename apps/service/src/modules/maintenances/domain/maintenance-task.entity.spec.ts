import { describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'

import { MaintenanceTask } from './maintenance-task.entity'

describe('MaintenanceTask entity', () => {
  it('creates a task with defaults and trims strings', () => {
    const task = MaintenanceTask.create('user-1', {
      vehicleId: 'veh-1',
      title: '  Para-barro esquerdo  ',
      notes: '  verificar  '
    })

    expect(task.title).toBe('Para-barro esquerdo')
    expect(task.rawNotes).toBe('verificar')
    expect(task.priority).toBe('NEXT_VISIT')
    expect(task.targetYear).toBeNull()
    expect(task.isCompleted).toBe(false)
    expect(task.completedAt).toBeNull()
  })

  it('toggles completion state and sets completedAt', () => {
    const task = MaintenanceTask.create('user-1', {
      vehicleId: 'veh-1',
      title: 'Velas',
      priority: 'FUTURE',
      targetYear: 2027
    })

    task.update({ isCompleted: true })
    expect(task.isCompleted).toBe(true)
    expect(task.completedAt).toBeInstanceOf(Date)

    task.update({ isCompleted: false })
    expect(task.isCompleted).toBe(false)
    expect(task.completedAt).toBeNull()
  })

  describe('recurring tasks', () => {
    function makeRecurring() {
      return MaintenanceTask.create('user-1', {
        vehicleId: 'veh-1',
        title: 'Lavagem completa',
        priority: 'RECURRING',
        intervalDays: 90
      })
    }

    it('renews the cycle from the informed day when marked as done', () => {
      const task = makeRecurring()

      task.update({
        markAsDone: true,
        doneAt: new Date('2026-11-20T15:30:00Z')
      })

      expect(task.lastDoneAt).toEqual(new Date('2026-11-20T00:00:00Z'))
      expect(task.nextDueDate).toEqual(new Date('2027-02-18T00:00:00Z'))
      expect(task.isCompleted).toBe(false)
    })

    it('uses the current moment without doneAt', () => {
      const task = makeRecurring()
      const before = Date.now()

      task.update({ markAsDone: true })

      expect(task.lastDoneAt?.getTime()).toBeGreaterThanOrEqual(before)
    })

    it('rejects a done day in the future and keeps the previous state', () => {
      const task = makeRecurring()
      const previousDue = task.nextDueDate
      const future = new Date()
      future.setUTCDate(future.getUTCDate() + 5)

      expect(() => task.update({ markAsDone: true, doneAt: future })).toThrow(
        PayloadError
      )
      expect(task.lastDoneAt).toBeNull()
      expect(task.nextDueDate).toEqual(previousDue)
    })
  })

  it('throws PayloadError for empty title or invalid targetYear', () => {
    expect(() =>
      MaintenanceTask.create('user-1', {
        vehicleId: 'veh-1',
        title: '   '
      })
    ).toThrow(PayloadError)

    expect(() =>
      MaintenanceTask.create('user-1', {
        vehicleId: 'veh-1',
        title: 'Freios',
        targetYear: 1990
      })
    ).toThrow(PayloadError)
  })
})
