import { FakeEventPublisher } from '@test/events/fake-event-publisher'
import { makeFuelLog } from '@test/factories/make-fuel-log'
import { makeVehicle } from '@test/factories/make-vehicle'
import { InMemoryFuelLogRepository } from '@test/repositories/in-memory-fuel-log.repository'
import { InMemoryMaintenanceRepository } from '@test/repositories/in-memory-maintenance.repository'
import { InMemoryVehicleRepository } from '@test/repositories/in-memory-vehicle.repository'
import { beforeEach, describe, expect, it } from 'vitest'

import { PayloadError } from '@/core/domain/errors/payload-error'
import { VehicleNotFoundError } from '@/modules/vehicles/application/errors/vehicle-not-found.error'
import { SyncVehicleOdometerService } from '@/modules/vehicles/application/services/sync-vehicle-odometer'
import type { Vehicle } from '@/modules/vehicles/domain/vehicle.entity'

import { ImportNotesUseCase } from './import-notes'
import { PreviewNotesImportUseCase } from './preview-notes-import'

const NOTE = `NOVEMBRO:

* 605 GASOLINA ( 1, 8, 15, 19, 25, 26 )
* 100 pai
* 154 casa

14/07/2025 — 114.000KM

* ÓLEO 5w30 MOTORCRAFT
* 2 PNEUS (DIANTEIRO)`

describe('Notes import', () => {
  let vehicleRepository: InMemoryVehicleRepository
  let fuelLogRepository: InMemoryFuelLogRepository
  let maintenanceRepository: InMemoryMaintenanceRepository
  let preview: PreviewNotesImportUseCase
  let importNotes: ImportNotesUseCase
  let vehicle: Vehicle

  beforeEach(() => {
    vehicleRepository = new InMemoryVehicleRepository()
    fuelLogRepository = new InMemoryFuelLogRepository()
    maintenanceRepository = new InMemoryMaintenanceRepository()

    preview = new PreviewNotesImportUseCase(
      vehicleRepository,
      fuelLogRepository,
      maintenanceRepository
    )
    importNotes = new ImportNotesUseCase(
      vehicleRepository,
      fuelLogRepository,
      maintenanceRepository,
      new SyncVehicleOdometerService(
        vehicleRepository,
        new FakeEventPublisher()
      )
    )

    vehicle = makeVehicle({
      initialOdometerKm: 90_000,
      currentOdometerKm: 110_000
    })
    vehicleRepository.items.push(vehicle)
  })

  describe('PreviewNotesImportUseCase', () => {
    it('should read the note and flag duplicates', async () => {
      fuelLogRepository.items.push(
        makeFuelLog({
          vehicleId: vehicle.id,
          userId: vehicle.userId,
          date: new Date('2025-11-08T00:00:00Z'),
          totalCost: 100.83
        })
      )

      const result = await preview.execute(vehicle.userId, {
        vehicleId: vehicle.id,
        text: NOTE,
        defaultYear: 2025
      })

      expect(result.isRight()).toBe(true)
      if (result.isRight()) {
        const [month] = result.value.months

        expect(month).toMatchObject({ year: 2025, month: 11 })
        expect(month.fuels[0]).toMatchObject({
          totalCost: 605,
          duplicate: true,
          hasFutureDate: false
        })
        expect(month.helps.map(({ name }) => name)).toEqual(['pai', 'casa'])
        expect(result.value.maintenances[0]).toMatchObject({
          odometerKm: 114_000,
          title: 'ÓLEO 5w30 MOTORCRAFT e mais 1 item',
          duplicate: false,
          isBelowInitialOdometer: false
        })
      }
    })

    it('should not preview for a vehicle of another user', async () => {
      const result = await preview.execute('other-user', {
        vehicleId: vehicle.id,
        text: NOTE,
        defaultYear: 2025
      })

      expect(result.isLeft() && result.value).toBeInstanceOf(
        VehicleNotFoundError
      )
    })
  })

  describe('ImportNotesUseCase', () => {
    const payload = () => ({
      vehicleId: vehicle.id,
      months: [
        {
          year: 2025,
          month: 11,
          fuels: [
            {
              fuelType: 'GASOLINE_COMMON' as const,
              totalCost: 605,
              days: [1, 8, 15, 19, 25, 26]
            }
          ],
          helps: [
            { name: 'pai', amount: 100 },
            { name: 'casa', amount: 154 }
          ]
        }
      ],
      maintenances: [
        {
          date: new Date('2025-07-14T00:00:00Z'),
          odometerKm: 114_000,
          title: 'Troca de óleo',
          items: [
            { name: 'ÓLEO 5w30 MOTORCRAFT', quantity: 1 },
            { name: 'PNEUS (DIANTEIRO)', quantity: 2 }
          ]
        }
      ]
    })

    it('should create the fuel logs without odometer and the maintenances at zero cost', async () => {
      const result = await importNotes.execute(vehicle.userId, payload())

      expect(result.isRight() && result.value).toEqual({
        fuelLogs: 6,
        maintenances: 1
      })

      expect(fuelLogRepository.items).toHaveLength(6)
      expect(fuelLogRepository.items[0]).toMatchObject({
        odometerKm: null,
        liters: null,
        pricePerLiter: null,
        sharedWith: 'pai, casa'
      })
      expect(
        fuelLogRepository.items.reduce((sum, log) => sum + log.totalCost, 0)
      ).toBeCloseTo(605, 2)
      expect(
        fuelLogRepository.items.reduce(
          (sum, log) => sum + log.reimbursedAmount,
          0
        )
      ).toBeCloseTo(254, 2)

      const [maintenance] = maintenanceRepository.items
      expect(maintenance).toMatchObject({
        title: 'Troca de óleo',
        type: 'PREVENTIVE',
        totalAmount: 0
      })
      expect(maintenance.items[1]).toMatchObject({ quantity: 2, unitPrice: 0 })

      expect(vehicleRepository.items[0].currentOdometerKm).toBe(114_000)
    })

    it('should write nothing when a maintenance is below the initial odometer', async () => {
      const data = payload()
      data.maintenances[0].odometerKm = 80_000

      const result = await importNotes.execute(vehicle.userId, data)

      expect(result.isLeft() && result.value).toBeInstanceOf(PayloadError)
      expect(fuelLogRepository.items).toHaveLength(0)
      expect(maintenanceRepository.items).toHaveLength(0)
    })

    it('should not import into a vehicle of another user', async () => {
      const result = await importNotes.execute('other-user', payload())

      expect(result.isLeft() && result.value).toBeInstanceOf(
        VehicleNotFoundError
      )
      expect(fuelLogRepository.items).toHaveLength(0)
    })
  })
})
