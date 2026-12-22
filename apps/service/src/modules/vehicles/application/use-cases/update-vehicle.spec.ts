import { faker } from '@faker-js/faker'
import { FakeEventPublisher } from '@test/events/fake-event-publisher'
import { makeVehicle } from '@test/factories/make-vehicle'
import { InMemoryVehicleRepository } from '@test/repositories/in-memory-vehicle.repository'
import { beforeEach, describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'
import { DOMAIN_EVENTS } from '@/core/domain/events/event.constants'

import { VehicleNotFoundError } from '../errors/vehicle-not-found.error'
import { UpdateVehicleUseCase } from './update-vehicle'

describe('UpdateVehicleUseCase', () => {
  let vehicleRepository: InMemoryVehicleRepository
  let eventPublisher: FakeEventPublisher
  let sut: UpdateVehicleUseCase

  beforeEach(() => {
    vehicleRepository = new InMemoryVehicleRepository()
    eventPublisher = new FakeEventPublisher()
    sut = new UpdateVehicleUseCase(vehicleRepository, eventPublisher)
  })

  it('should publish an event only when the tank capacity changes', async () => {
    const vehicle = makeVehicle({ fuelTankCapacityLiters: 50 })
    vehicleRepository.items.push(vehicle)

    await sut.execute(vehicle.userId, vehicle.id, {
      fuelTankCapacityLiters: 50
    })

    expect(eventPublisher.published).toHaveLength(0)

    await sut.execute(vehicle.userId, vehicle.id, {
      fuelTankCapacityLiters: 44
    })

    expect(eventPublisher.published).toEqual([
      {
        event: DOMAIN_EVENTS.VEHICLE_TANK_CAPACITY_UPDATED,
        payload: {
          vehicleId: vehicle.id,
          userId: vehicle.userId,
          fuelTankCapacityLiters: 44
        }
      }
    ])
  })

  it('should update a vehicle of the user', async () => {
    const vehicle = makeVehicle()
    vehicleRepository.items.push(vehicle)

    const name = faker.vehicle.model()

    const result = await sut.execute(vehicle.userId, vehicle.id, {
      name,
      isActive: false
    })

    expect(result.isRight()).toBe(true)
    expect(vehicleRepository.items[0].name).toBe(name)
    expect(vehicleRepository.items[0].isActive).toBe(false)
  })

  it('should not update the vehicle of another user', async () => {
    const vehicle = makeVehicle()
    const name = vehicle.name
    vehicleRepository.items.push(vehicle)

    const result = await sut.execute(
      faker.string.alphanumeric(32),
      vehicle.id,
      {
        name: faker.vehicle.model()
      }
    )

    expect(result.isLeft()).toBe(true)
    expect(result.value).toBeInstanceOf(VehicleNotFoundError)
    expect(vehicleRepository.items[0].name).toBe(name)
  })

  it('should return PayloadError for an invalid update', async () => {
    const vehicle = makeVehicle({
      initialOdometerKm: 10_000,
      currentOdometerKm: 20_000
    })
    vehicleRepository.items.push(vehicle)

    const result = await sut.execute(vehicle.userId, vehicle.id, {
      currentOdometerKm: 5_000
    })

    expect(result.isLeft()).toBe(true)
    expect(result.value).toBeInstanceOf(PayloadError)
    expect(vehicleRepository.items[0].currentOdometerKm).toBe(20_000)
  })
})
