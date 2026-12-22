import { faker } from '@faker-js/faker'
import { makeFuelLog } from '@test/factories/make-fuel-log'
import { InMemoryFuelLogRepository } from '@test/repositories/in-memory-fuel-log.repository'
import { describe, expect, it } from 'vitest'

import { VehicleTankCapacityUpdatedListener } from './vehicle-tank-capacity-updated.listener'

describe('VehicleTankCapacityUpdatedListener', () => {
  it('should recalculate the estimated consumption with the new capacity', async () => {
    const repository = new InMemoryFuelLogRepository()
    const sut = new VehicleTankCapacityUpdatedListener(repository)
    const owner = {
      vehicleId: faker.string.uuid(),
      userId: faker.string.alphanumeric(32)
    }
    const base = {
      ...owner,
      fuelType: 'GASOLINE_COMMON' as const,
      isFullTank: false,
      liters: 20
    }
    const first = makeFuelLog({
      ...base,
      odometerKm: 10_000,
      tankLevelPercent: 75
    })
    const second = makeFuelLog({
      ...base,
      odometerKm: 10_300,
      tankLevelPercent: 50
    })
    repository.items.push(first, second)

    await sut.handle({ ...owner, fuelTankCapacityLiters: 40 })

    expect(repository.byId(second.id)?.consumptionKmPerLiter).toBe(10)
    expect(repository.byId(second.id)?.isConsumptionEstimated).toBe(true)

    await sut.handle({ ...owner, fuelTankCapacityLiters: null })

    expect(repository.byId(second.id)?.consumptionKmPerLiter).toBeNull()
    expect(repository.byId(second.id)?.isConsumptionEstimated).toBe(false)
  })
})
