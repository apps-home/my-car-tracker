import { Injectable, Logger } from '@nestjs/common'
import { OnEvent } from '@nestjs/event-emitter'

import {
  DOMAIN_EVENTS,
  type VehicleTankCapacityUpdatedEvent
} from '@/core/domain/events/event.constants'

import { recalculateChain } from '../application/fuel-log-chain'
import { FuelLogRepository } from '../domain/fuel-log.repository'

/** A capacidade do tanque mudou: refaz o consumo estimado pelo nível do tanque */
@Injectable()
export class VehicleTankCapacityUpdatedListener {
  private readonly logger = new Logger(VehicleTankCapacityUpdatedListener.name)

  constructor(private fuelLogRepository: FuelLogRepository) {}

  @OnEvent(DOMAIN_EVENTS.VEHICLE_TANK_CAPACITY_UPDATED)
  async handle({
    vehicleId,
    userId,
    fuelTankCapacityLiters
  }: VehicleTankCapacityUpdatedEvent): Promise<void> {
    try {
      const fuelLogs = await this.fuelLogRepository.findAllByVehicle(
        vehicleId,
        userId
      )

      await this.fuelLogRepository.saveConsumption(
        recalculateChain(fuelLogs, fuelTankCapacityLiters)
      )
    } catch (error) {
      // O evento roda fora da requisição: um erro aqui não pode derrubar o processo
      this.logger.error(
        `Failed to recalculate consumption of vehicle ${vehicleId}`,
        error instanceof Error ? error.stack : error
      )
    }
  }
}
