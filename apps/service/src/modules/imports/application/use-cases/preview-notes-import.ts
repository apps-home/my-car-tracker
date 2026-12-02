import { Injectable } from '@nestjs/common'

import { Either, left, right } from '@/core/utils/Either'
import { addDaysUtc, startOfDayUtc } from '@/core/utils/utc-date'
import { FuelLogRepository } from '@/modules/fuel-logs/domain/fuel-log.repository'
import { MaintenanceRepository } from '@/modules/maintenances/domain/maintenance.repository'
import { VehicleNotFoundError } from '@/modules/vehicles/application/errors/vehicle-not-found.error'
import { VehicleRepository } from '@/modules/vehicles/domain/vehicle.repository'

import type {
  NotesImportPreview,
  PreviewNotesImportPayload
} from '../../domain/dto/notes-import.payload'
import { expandMonth, suggestMaintenanceTitle } from '../../domain/notes-import'
import { parseNotes } from '../../domain/notes-parser'

type Response = Either<VehicleNotFoundError, NotesImportPreview>

const dayKey = (date: Date) => date.toISOString().slice(0, 10)

/**
 * Lê a nota sem gravar nada: devolve o que foi reconhecido, o que foi ignorado e
 * os avisos de cada registro (duplicado, data futura, km abaixo do inicial).
 */
@Injectable()
export class PreviewNotesImportUseCase {
  constructor(
    private vehicleRepository: VehicleRepository,
    private fuelLogRepository: FuelLogRepository,
    private maintenanceRepository: MaintenanceRepository
  ) {}

  async execute(
    userId: string,
    { vehicleId, text, defaultYear }: PreviewNotesImportPayload
  ): Promise<Response> {
    const vehicle = await this.vehicleRepository.findById(vehicleId, userId)

    if (!vehicle) {
      return left(new VehicleNotFoundError())
    }

    const parsed = parseNotes(text, defaultYear)
    // Um dia de folga cobre o fuso do celular, como nas entidades
    const lastValidDay = addDaysUtc(startOfDayUtc(new Date()), 1)

    const [fuelLogs, maintenances] = await Promise.all([
      this.fuelLogRepository.findAllByVehicle(vehicleId, userId),
      this.maintenanceRepository.list({ userId, vehicleId })
    ])

    const existingFuel = new Set(
      fuelLogs.map(
        (log) => `${dayKey(log.date)}:${Math.round(log.totalCost * 100)}`
      )
    )
    const existingMaintenance = new Set(
      maintenances.map((item) => `${dayKey(item.date)}:${item.odometerKm}`)
    )

    return right({
      months: parsed.months.map((month) => ({
        ...month,
        fuels: month.fuels.map((fuel) => {
          const logs = expandMonth({
            year: month.year,
            month: month.month,
            fuels: [fuel],
            helps: []
          })

          return {
            ...fuel,
            duplicate: logs.some((log) =>
              existingFuel.has(
                `${dayKey(log.date)}:${Math.round(log.totalCost * 100)}`
              )
            ),
            hasFutureDate: logs.some((log) => log.date > lastValidDay)
          }
        })
      })),
      maintenances: parsed.maintenances.map((maintenance) => ({
        ...maintenance,
        title: suggestMaintenanceTitle(maintenance.items),
        duplicate: existingMaintenance.has(
          `${dayKey(maintenance.date)}:${maintenance.odometerKm}`
        ),
        isFutureDate: maintenance.date > lastValidDay,
        isBelowInitialOdometer:
          maintenance.odometerKm < vehicle.initialOdometerKm
      })),
      ignored: parsed.ignored
    })
  }
}
