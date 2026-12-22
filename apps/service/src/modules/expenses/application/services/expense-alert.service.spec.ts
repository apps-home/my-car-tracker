import { makeExpense } from '@test/factories/make-expense'
import { makeUser } from '@test/factories/make-user'
import { makeVehicle } from '@test/factories/make-vehicle'
import { FakeNotifier } from '@test/notifications/fake-notifier'
import { InMemoryExpenseRepository } from '@test/repositories/in-memory-expense.repository'
import { InMemoryUserRepository } from '@test/repositories/in-memory-user.repository'
import { InMemoryVehicleRepository } from '@test/repositories/in-memory-vehicle.repository'
import { FakeWebhook } from '@test/webhooks/fake-webhook'
import { beforeEach, describe, expect, it } from 'vitest'

import { NOTIFICATION_WORKFLOWS } from '@/core/domain/notifications/notification.constants'
import { WEBHOOKS } from '@/core/domain/webhooks/domain-webhook.interface'
import type { ExpenseProps } from '@/modules/expenses/domain/expense.entity'
import type { Vehicle } from '@/modules/vehicles/domain/vehicle.entity'

import { ExpenseAlertService } from './expense-alert.service'

const day = (value: string) => new Date(`${value}T00:00:00Z`)

describe('ExpenseAlertService', () => {
  let expenseRepository: InMemoryExpenseRepository
  let vehicleRepository: InMemoryVehicleRepository
  let notifier: FakeNotifier
  let webhook: FakeWebhook
  let vehicle: Vehicle
  let sut: ExpenseAlertService

  beforeEach(() => {
    const userRepository = new InMemoryUserRepository()
    const user = makeUser()
    userRepository.items.push(user)
    expenseRepository = new InMemoryExpenseRepository()
    vehicleRepository = new InMemoryVehicleRepository()
    notifier = new FakeNotifier()
    webhook = new FakeWebhook()
    vehicle = makeVehicle({ userId: user.id })
    vehicleRepository.items.push(vehicle)
    sut = new ExpenseAlertService(
      expenseRepository,
      vehicleRepository,
      userRepository,
      notifier,
      webhook
    )
  })

  function addBill(override: Partial<ExpenseProps> = {}) {
    const expense = makeExpense({
      userId: vehicle.userId,
      vehicleId: vehicle.id,
      description: 'IPVA 2027',
      date: day('2027-01-20'),
      isPaid: false,
      ...override
    })
    expenseRepository.items.push(expense)
    return expense
  }

  it('should notify in-app and through the webhook within 7 days', async () => {
    const expense = addBill()

    expect((await sut.run(day('2027-01-12'))).notified).toBe(0)
    expect((await sut.run(day('2027-01-13'))).notified).toBe(1)

    expect(notifier.sent[0]).toMatchObject({
      workflow: NOTIFICATION_WORKFLOWS.EXPENSE_DUE,
      payload: {
        expenseId: expense.id,
        status: 'DUE_SOON',
        daysRemaining: 7,
        dueDate: '2027-01-20'
      }
    })
    expect(notifier.sent[0].payload.message).toContain('vence em 7 dias')
    expect(webhook.triggered[0].path).toBe(WEBHOOKS.EXPENSE_DUE)
    expect(expenseRepository.items[0].lastNotifiedAt).not.toBeNull()
  })

  it('should try again when every channel fails', async () => {
    addBill()
    notifier.result = 'failed'
    webhook.result = false

    expect((await sut.run(day('2027-01-15'))).notified).toBe(0)
    expect(expenseRepository.items[0].lastNotifiedAt).toBeNull()
  })

  it('should skip paid bills and sold vehicles', async () => {
    addBill({ isPaid: true })
    expect((await sut.run(day('2027-01-20'))).evaluated).toBe(0)

    addBill()
    vehicle.update({ isActive: false })
    expect((await sut.run(day('2027-01-20'))).notified).toBe(0)
  })
})
