import { faker } from '@faker-js/faker'
import { makeExpense, makeExpensePayload } from '@test/factories/make-expense'
import { describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'

import { Expense } from './expense.entity'

describe('Expense entity', () => {
  const userId = faker.string.alphanumeric(32)

  describe('create()', () => {
    it('should normalize the values and apply the defaults', () => {
      const expense = Expense.create(
        userId,
        makeExpensePayload({
          date: new Date('2026-03-10T21:30:00Z'),
          amount: 12.345,
          description: '  Pedágio Bandeirantes  ',
          locationOrRoute: '  ',
          paymentMethod: undefined
        })
      )

      expect(expense.userId).toBe(userId)
      expect(expense.date).toEqual(new Date('2026-03-10T00:00:00Z'))
      expect(expense.amount).toBe(12.35)
      expect(expense.description).toBe('Pedágio Bandeirantes')
      expect(expense.locationOrRoute).toBeNull()
      expect(expense.paymentMethod).toBeNull()
      expect(expense.odometerKm).toBeNull()
      expect(expense.receiptUrl).toBeNull()
    })

    it.each([
      ['an empty description', { description: '   ' }],
      ['a zero amount', { amount: 0 }],
      ['a negative odometer', { odometerKm: -1 }]
    ])('should reject %s', (_, override) => {
      expect(() =>
        Expense.create(userId, makeExpensePayload(override))
      ).toThrow(PayloadError)
    })
  })

  describe('update()', () => {
    it('should ignore undefined fields and keep the identity', () => {
      const expense = makeExpense()
      const { id, vehicleId, userId: owner, createdAt, amount } = expense

      expense.update({ amount: undefined, notes: 'Ida e volta' })

      expect(expense.id).toBe(id)
      expect(expense.vehicleId).toBe(vehicleId)
      expect(expense.userId).toBe(owner)
      expect(expense.createdAt).toBe(createdAt)
      expect(expense.amount).toBe(amount)
      expect(expense.notes).toBe('Ida e volta')
    })

    it('should clear nullable fields with null', () => {
      const expense = makeExpense({ odometerKm: 1000, paymentMethod: 'TAG' })

      expense.update({ odometerKm: null, paymentMethod: null })

      expect(expense.odometerKm).toBeNull()
      expect(expense.paymentMethod).toBeNull()
    })

    it('should throw PayloadError and keep the previous state', () => {
      const expense = makeExpense()
      const description = expense.description

      expect(() => expense.update({ description: '' })).toThrow(PayloadError)
      expect(expense.description).toBe(description)
    })
  })

  describe('bills to pay', () => {
    const day = (value: string) => new Date(`${value}T00:00:00Z`)

    it('should default to unpaid only when the date is in the future', () => {
      const create = (date: Date, isPaid?: boolean) =>
        Expense.create('user', makeExpensePayload({ date, isPaid })).isPaid

      expect(create(day('2020-01-01'))).toBe(true)
      expect(create(day('2099-01-01'))).toBe(false)
      expect(create(day('2099-01-01'), true)).toBe(true)
      expect(create(day('2020-01-01'), false)).toBe(false)
    })

    it('should alert before, on the due date and weekly after it', () => {
      const pending = (today: string, lastNotified: string | null) =>
        makeExpense({
          isPaid: false,
          date: day('2027-01-20'),
          lastNotifiedAt: lastNotified
            ? new Date(`${lastNotified}T11:00:00Z`)
            : null
        }).hasPendingAlert(day(today))

      expect(pending('2027-01-12', null)).toBe(false)
      expect(pending('2027-01-13', null)).toBe(true)
      expect(pending('2027-01-19', '2027-01-13')).toBe(false)
      expect(pending('2027-01-20', '2027-01-13')).toBe(true)
      expect(pending('2027-01-26', '2027-01-20')).toBe(false)
      expect(pending('2027-01-27', '2027-01-20')).toBe(true)
    })

    it('should forget the last notice when the due date changes or it is reopened', () => {
      const props = { lastNotifiedAt: new Date(), date: day('2027-01-20') }

      const moved = makeExpense({ ...props, isPaid: false })
      moved.update({ amount: 10 })
      expect(moved.lastNotifiedAt).not.toBeNull()
      moved.update({ date: day('2027-02-20') })
      expect(moved.lastNotifiedAt).toBeNull()

      const reopened = makeExpense({ ...props, isPaid: true })
      reopened.update({ isPaid: false })
      expect(reopened.lastNotifiedAt).toBeNull()
    })
  })
})
