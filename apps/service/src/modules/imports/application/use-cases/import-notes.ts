import { Injectable } from '@nestjs/common'

import { PayloadError } from '@/core/domain/errors/payload-error'
import { Either, left, right } from '@/core/utils/Either'
import { FuelLog } from '@/modules/fuel-logs/domain/fuel-log.entity'
import { FuelLogRepository } from '@/modules/fuel-logs/domain/fuel-log.repository'
import { validateMaintenanceOdometer } from '@/modules/maintenances/application/validate-maintenance-odometer'
import { Maintenance } from '@/modules/maintenances/domain/maintenance.entity'
import { MaintenanceRepository } from '@/modules/maintenances/domain/maintenance.repository'
import { VehicleNotFoundError } from '@/modules/vehicles/application/errors/vehicle-not-found.error'
import { SyncVehicleOdometerService } from '@/modules/vehicles/application/services/sync-vehicle-odometer'
import { VehicleRepository } from '@/modules/vehicles/domain/vehicle.repository'

import type {
  ImportNotesPayload,
  ImportNotesResult
} from '../../domain/dto/notes-import.payload'
import { expandMonth } from '../../domain/notes-import'

type Response = Either<VehicleNotFoundError | PayloadError, ImportNotesResult>

/**
 * Grava o que foi confirmado na prévia. Abastecimentos entram sem km, litros e
 * preço (ficam fora do km/L); manutenções entram com custo zero e sem vínculo
 * com planos. Tudo é validado antes de gravar o primeiro registro.
 */
@Injectable()
export class ImportNotesUseCase {
  constructor(
    private vehicleRepository: VehicleRepository,
    private fuelLogRepository: FuelLogRepository,
    private maintenanceRepository: MaintenanceRepository,
    private syncVehicleOdometer: SyncVehicleOdometerService
  ) {}

  async execute(
    userId: string,
    { vehicleId, months, maintenances }: ImportNotesPayload
  ): Promise<Response> {
    const vehicle = await this.vehicleRepository.findById(vehicleId, userId)

    if (!vehicle) {
      return left(new VehicleNotFoundError())
    }

    let fuelLogs: FuelLog[]
    let records: Maintenance[]

    try {
      fuelLogs = months.flatMap(expandMonth).map((log) =>
        FuelLog.create(userId, {
          vehicleId,
          date: log.date,
          odometerKm: null,
          fuelType: log.fuelType,
          liters: null,
          pricePerLiter: null,
          totalCost: log.totalCost,
          reimbursedAmount: log.reimbursedAmount,
          sharedWith: log.sharedWith,
          isFullTank: false
        })
      )

      records = maintenances.map((maintenance) =>
        Maintenance.create(userId, {
          vehicleId,
          type: maintenance.type ?? 'PREVENTIVE',
          title: maintenance.title,
          date: maintenance.date,
          odometerKm: maintenance.odometerKm,
          items: maintenance.items.map((item) => ({
            name: item.name,
            quantity: item.quantity,
            unitPrice: 0
          }))
        })
      )
    } catch (error) {
      if (error instanceof PayloadError) {
        return left(error)
      }

      throw error
    }

    for (const record of records) {
      const odometerError = validateMaintenanceOdometer(vehicle, record)

      if (odometerError) {
        return left(odometerError)
      }
    }

    await this.fuelLogRepository.createMany(fuelLogs)

    for (const record of records) {
      await this.maintenanceRepository.create(record)
    }

    if (records.length) {
      await this.syncVehicleOdometer.execute(
        vehicle,
        Math.max(...records.map((record) => record.odometerKm))
      )
    }

    return right({ fuelLogs: fuelLogs.length, maintenances: records.length })
  }
}
