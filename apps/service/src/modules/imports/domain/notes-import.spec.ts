import { describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'

import {
  expandMonth,
  splitEvenly,
  splitProportionally,
  suggestMaintenanceTitle
} from './notes-import'

describe('splitEvenly', () => {
  it('should not lose cents', () => {
    const parts = splitEvenly(605, 6)

    expect(parts).toEqual([100.83, 100.83, 100.83, 100.83, 100.83, 100.85])
    expect(parts.reduce((sum, value) => sum + value, 0)).toBeCloseTo(605, 2)
  })
})

describe('splitProportionally', () => {
  it('should follow the weights and keep the total', () => {
    expect(splitProportionally(100, [200, 100, 100])).toEqual([50, 25, 25])
    expect(
      splitProportionally(254, [100.83, 100.83, 100.85]).reduce(
        (sum, value) => sum + value,
        0
      )
    ).toBeCloseTo(254, 2)
  })
})

describe('expandMonth', () => {
  it('should create one fuel log per day and spread the help of the month', () => {
    const logs = expandMonth({
      year: 2026,
      month: 11,
      fuels: [
        {
          fuelType: 'GASOLINE_COMMON',
          totalCost: 605,
          days: [1, 8, 15, 19, 25, 26]
        }
      ],
      helps: [
        { name: 'pai', amount: 100 },
        { name: 'casa', amount: 154 }
      ]
    })

    expect(logs).toHaveLength(6)
    expect(logs[0]).toMatchObject({
      date: new Date('2026-11-01T00:00:00Z'),
      fuelType: 'GASOLINE_COMMON',
      totalCost: 100.83,
      sharedWith: 'pai, casa'
    })
    expect(
      logs.reduce((sum, log) => sum + log.reimbursedAmount, 0)
    ).toBeCloseTo(254, 2)
  })

  it('should use the last day of the month when the line has no days', () => {
    const [log] = expandMonth({
      year: 2026,
      month: 2,
      fuels: [{ fuelType: 'ETHANOL', totalCost: 200, days: [] }],
      helps: []
    })

    expect(log).toMatchObject({
      date: new Date('2026-02-28T00:00:00Z'),
      reimbursedAmount: 0,
      sharedWith: null
    })
  })

  it('should reject a help bigger than the fuel of the month', () => {
    expect(() =>
      expandMonth({
        year: 2026,
        month: 3,
        fuels: [{ fuelType: 'ETHANOL', totalCost: 100, days: [1] }],
        helps: [{ name: 'pai', amount: 150 }]
      })
    ).toThrow(PayloadError)
  })
})

describe('suggestMaintenanceTitle', () => {
  it('should use the first item and count the rest', () => {
    expect(
      suggestMaintenanceTitle([
        { name: 'ÓLEO 5w30', quantity: 1 },
        { name: 'FILTRO DE ÓLEO', quantity: 1 },
        { name: 'FILTRO DE AR', quantity: 1 }
      ])
    ).toBe('ÓLEO 5w30 e mais 2 itens')
    expect(suggestMaintenanceTitle([])).toBe('Manutenção')
  })
})
