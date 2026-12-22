import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'

import {
  type ConsumptionInput,
  type ConsumptionResult,
  calculateConsumption,
  calculateEthanolParity,
  compareByOdometer,
  sumConsumption,
  sumSingleFuelConsumption
} from './fuel-consumption'

function makeInput(override: Partial<ConsumptionInput>): ConsumptionInput {
  return {
    id: faker.string.uuid(),
    date: faker.date.recent(),
    fuelType: 'GASOLINE_COMMON',
    odometerKm: faker.number.int({ min: 0, max: 100_000 }),
    liters: faker.number.float({ min: 10, max: 50, fractionDigits: 3 }),
    totalCost: faker.number.float({ min: 50, max: 300, fractionDigits: 2 }),
    isFullTank: true,
    tankLevelPercent: null,
    ...override
  }
}

describe('calculateConsumption', () => {
  it('should leave the first full tank without consumption', () => {
    const first = makeInput({ odometerKm: 10_000 })

    const results = calculateConsumption([first])

    expect(results.get(first.id)).toEqual({
      distanceDrivenKm: null,
      consumptionKmPerLiter: null,
      costPerKm: null,
      periodLiters: null,
      periodCost: null,
      isEstimated: false,
      isMixedFuel: false,
      coveredBy: null
    })
  })

  it('should calculate consumption between two full tanks', () => {
    const first = makeInput({ odometerKm: 10_000 })
    const second = makeInput({
      odometerKm: 10_500,
      liters: 40,
      totalCost: 236
    })

    const result = calculateConsumption([second, first]).get(second.id)

    expect(result).toEqual({
      distanceDrivenKm: 500,
      consumptionKmPerLiter: 12.5,
      costPerKm: 0.472,
      periodLiters: 40,
      periodCost: 236,
      isEstimated: false,
      isMixedFuel: false,
      coveredBy: null
    })
  })

  it('should add partial fills to the period closed by the next full tank', () => {
    const first = makeInput({ odometerKm: 20_000 })
    const partial = makeInput({
      odometerKm: 20_200,
      liters: 10,
      totalCost: 60,
      isFullTank: false
    })
    const full = makeInput({ odometerKm: 20_600, liters: 30, totalCost: 180 })

    const results = calculateConsumption([full, partial, first])

    expect(results.get(partial.id)?.consumptionKmPerLiter).toBeNull()
    expect(results.get(full.id)).toEqual({
      distanceDrivenKm: 600,
      consumptionKmPerLiter: 15,
      costPerKm: 0.4,
      periodLiters: 40,
      periodCost: 240,
      isEstimated: false,
      isMixedFuel: false,
      coveredBy: null
    })
  })

  it('should ignore partial fills before the first full tank', () => {
    const partial = makeInput({ odometerKm: 9_000, isFullTank: false })
    const first = makeInput({ odometerKm: 10_000 })
    const second = makeInput({ odometerKm: 10_400, liters: 40, totalCost: 200 })

    const results = calculateConsumption([partial, first, second])

    expect(results.get(partial.id)?.distanceDrivenKm).toBeNull()
    expect(results.get(first.id)?.distanceDrivenKm).toBeNull()
    expect(results.get(second.id)?.consumptionKmPerLiter).toBe(10)
  })

  it('should not divide by zero when the odometer did not move', () => {
    const first = makeInput({ odometerKm: 10_000 })
    const second = makeInput({ odometerKm: 10_000 })
    const third = makeInput({ odometerKm: 10_300, liters: 20, totalCost: 100 })

    const results = calculateConsumption([first, second, third])

    expect(results.get(second.id)?.consumptionKmPerLiter).toBeNull()
    expect(results.get(third.id)?.consumptionKmPerLiter).toBe(15)
  })

  it('should round the derived values', () => {
    const first = makeInput({ odometerKm: 0 })
    const second = makeInput({
      odometerKm: 527,
      liters: 42.35,
      totalCost: 249.82
    })

    const result = calculateConsumption([first, second]).get(second.id)

    expect(result?.consumptionKmPerLiter).toBe(12.44)
    expect(result?.costPerKm).toBe(0.474)
  })
})

describe('calculateConsumption with imported fuel logs', () => {
  it('should leave out fuel logs without odometer', () => {
    const imported = makeInput({ odometerKm: null, liters: null })
    const first = makeInput({ odometerKm: 10_000 })
    const second = makeInput({ odometerKm: 10_500, liters: 40, totalCost: 236 })

    const results = calculateConsumption([imported, first, second])

    expect(results.get(imported.id)?.consumptionKmPerLiter).toBeNull()
    expect(results.get(second.id)?.consumptionKmPerLiter).toBe(12.5)
  })

  it('should open a new period at a full tank without liters', () => {
    const first = makeInput({ odometerKm: 10_000 })
    const unmeasured = makeInput({ odometerKm: 10_400, liters: null })
    const next = makeInput({ odometerKm: 10_900, liters: 40, totalCost: 236 })

    const results = calculateConsumption([first, unmeasured, next])

    expect(results.get(unmeasured.id)?.distanceDrivenKm).toBeNull()
    expect(results.get(next.id)?.distanceDrivenKm).toBe(500)
  })

  it('should break the period at a partial fill without liters', () => {
    const first = makeInput({ odometerKm: 10_000 })
    const unmeasured = makeInput({
      odometerKm: 10_200,
      liters: null,
      isFullTank: false
    })
    const next = makeInput({ odometerKm: 10_500 })

    const results = calculateConsumption([first, unmeasured, next])

    expect(results.get(next.id)?.consumptionKmPerLiter).toBeNull()
  })
})

describe('calculateConsumption with tank level', () => {
  const TANK = 50

  function partial(override: Partial<ConsumptionInput>) {
    return makeInput({ isFullTank: false, ...override })
  }

  function entriesOf(logs: ConsumptionInput[]) {
    const results = calculateConsumption(logs, TANK)

    return logs.map((fuelLog) => ({
      fuelLog,
      consumption: results.get(fuelLog.id) as ConsumptionResult
    }))
  }

  it('should estimate consumption between two partial fills', () => {
    const first = partial({ odometerKm: 10_000, tankLevelPercent: 50 })
    const second = partial({
      odometerKm: 10_200,
      liters: 20,
      totalCost: 120,
      tankLevelPercent: 50
    })

    const result = calculateConsumption([second, first], TANK).get(second.id)

    expect(result).toEqual({
      distanceDrivenKm: 200,
      consumptionKmPerLiter: 10,
      costPerKm: 0.6,
      periodLiters: 20,
      periodCost: 120,
      isEstimated: true,
      isMixedFuel: false,
      coveredBy: null
    })
  })

  it('should consider the difference between the tank levels', () => {
    const first = partial({ odometerKm: 10_000, tankLevelPercent: 75 })
    const second = partial({
      odometerKm: 10_225,
      liters: 10,
      totalCost: 60,
      tankLevelPercent: 50
    })

    const result = calculateConsumption([first, second], TANK).get(second.id)

    expect(result?.periodLiters).toBe(22.5)
    expect(result?.periodCost).toBe(135)
    expect(result?.consumptionKmPerLiter).toBe(10)
  })

  it('should not estimate without the tank capacity or with GNV', () => {
    const first = partial({ odometerKm: 10_000, tankLevelPercent: 50 })
    const second = partial({
      odometerKm: 10_200,
      liters: 20,
      tankLevelPercent: 50
    })
    const gnv = partial({ odometerKm: 10_100, fuelType: 'GNV' })

    expect(
      calculateConsumption([first, second]).get(second.id)?.distanceDrivenKm
    ).toBeNull()
    expect(
      calculateConsumption([first, gnv, second], TANK).get(second.id)
        ?.distanceDrivenKm
    ).toBeNull()
  })

  it('should keep the period open through fills without level and short periods', () => {
    const first = partial({ odometerKm: 10_000, tankLevelPercent: 50 })
    const noLevel = partial({ odometerKm: 10_050, liters: 10 })
    const short = partial({
      odometerKm: 10_100,
      liters: 10,
      tankLevelPercent: 75
    })
    const last = partial({
      odometerKm: 10_300,
      liters: 10,
      tankLevelPercent: 50
    })

    const results = calculateConsumption([first, noLevel, short, last], TANK)

    expect(results.get(noLevel.id)?.distanceDrivenKm).toBeNull()
    // Só 7,5 L gastos: menos de 1/4 do tanque
    expect(results.get(short.id)?.distanceDrivenKm).toBeNull()
    expect(results.get(last.id)).toMatchObject({
      distanceDrivenKm: 300,
      periodLiters: 30,
      consumptionKmPerLiter: 10
    })
  })

  it('should break the estimate at a fill without liters', () => {
    const first = partial({ odometerKm: 10_000, tankLevelPercent: 50 })
    const unmeasured = partial({ odometerKm: 10_100, liters: null })
    const last = partial({
      odometerKm: 10_300,
      liters: 20,
      tankLevelPercent: 50
    })

    const results = calculateConsumption([first, unmeasured, last], TANK)

    expect(results.get(last.id)?.distanceDrivenKm).toBeNull()
  })

  it('should prefer the exact period and not count its estimates twice', () => {
    const full = makeInput({ odometerKm: 10_000 })
    const middle = partial({
      odometerKm: 10_200,
      liters: 10,
      totalCost: 60,
      tankLevelPercent: 80
    })
    const closing = makeInput({
      odometerKm: 10_500,
      liters: 40,
      totalCost: 240
    })
    const entries = entriesOf([full, middle, closing])

    expect(entries[1].consumption).toMatchObject({
      isEstimated: true,
      distanceDrivenKm: 200,
      coveredBy: closing.id
    })
    expect(entries[2].consumption).toMatchObject({
      isEstimated: false,
      distanceDrivenKm: 500,
      periodLiters: 50
    })
    expect(sumConsumption(entries)).toMatchObject({
      distanceKm: 500,
      consumptionKmPerLiter: 10,
      isEstimated: false
    })
    // Sem o tanque cheio que a inclui (ex.: filtro de mês), a estimativa conta
    expect(sumConsumption(entries.slice(0, 2))).toMatchObject({
      distanceKm: 200,
      isEstimated: true
    })
  })

  it('should leave mixed fuel estimates out of the consumption per fuel', () => {
    const gasoline = partial({ odometerKm: 10_000, tankLevelPercent: 50 })
    const ethanol = partial({
      odometerKm: 10_200,
      liters: 20,
      fuelType: 'ETHANOL',
      tankLevelPercent: 50
    })
    const additive = partial({
      odometerKm: 10_400,
      liters: 20,
      fuelType: 'GASOLINE_ADDITIVE',
      tankLevelPercent: 50
    })
    const entries = entriesOf([gasoline, ethanol, additive])

    expect(entries[1].consumption.isMixedFuel).toBe(true)
    expect(sumConsumption(entries).distanceKm).toBe(400)
    expect(sumSingleFuelConsumption(entries).distanceKm).toBe(0)
    expect(calculateEthanolParity(entries)).toBeNull()
  })
})

describe('compareByOdometer', () => {
  it('should order by odometer and then by date', () => {
    const early = makeInput({ odometerKm: 100, date: new Date('2026-01-01') })
    const late = makeInput({ odometerKm: 100, date: new Date('2026-01-02') })
    const higher = makeInput({ odometerKm: 50, date: new Date('2026-03-01') })

    expect([late, higher, early].sort(compareByOdometer)).toEqual([
      higher,
      early,
      late
    ])
  })
})
