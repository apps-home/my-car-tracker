import type { ListVehiclesParams } from './dto/vehicle.payload'
import type { Vehicle } from './vehicle.entity'

/** Km do painel anotado em um lançamento */
export interface OdometerReading {
  vehicleId: string
  date: Date
  odometerKm: number
}

export abstract class VehicleRepository {
  abstract findById(id: string, userId: string): Promise<Vehicle | null>
  abstract list(params: ListVehiclesParams): Promise<Vehicle[]>
  /** Sem usuário (listener e cron) */
  abstract findManyByIdsForSystem(ids: string[]): Promise<Vehicle[]>
  /** Km dos abastecimentos, despesas e manutenções a partir de `since`, sem ordem */
  abstract listOdometerReadings(
    userId: string,
    since: Date
  ): Promise<OdometerReading[]>
  abstract create(vehicle: Vehicle): Promise<void>
  abstract save(vehicle: Vehicle): Promise<void>
  abstract delete(vehicle: Vehicle): Promise<void>
}
