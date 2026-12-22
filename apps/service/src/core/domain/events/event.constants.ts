/** Eventos de domínio publicados pelo DomainEventPublisher */
export const DOMAIN_EVENTS = {
  /** O odômetro do veículo subiu (payload: VehicleOdometerUpdatedEvent) */
  VEHICLE_ODOMETER_UPDATED: 'vehicle.odometer-updated',
  /** A capacidade do tanque mudou (payload: VehicleTankCapacityUpdatedEvent) */
  VEHICLE_TANK_CAPACITY_UPDATED: 'vehicle.tank-capacity-updated'
} as const

export interface VehicleOdometerUpdatedEvent {
  vehicleId: string
  userId: string
  currentOdometerKm: number
}

export interface VehicleTankCapacityUpdatedEvent {
  vehicleId: string
  userId: string
  fuelTankCapacityLiters: number | null
}
