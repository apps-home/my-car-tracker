import { Injectable } from '@nestjs/common'

import { isInDateRange, toDateRange } from '@/core/utils/date-range'
import { Either, left, right } from '@/core/utils/Either'
import { round } from '@/core/utils/round'
import { VehicleNotFoundError } from '@/modules/vehicles/application/errors/vehicle-not-found.error'
import type { FuelType } from '@/modules/vehicles/domain/fuel-type'
import { VehicleRepository } from '@/modules/vehicles/domain/vehicle.repository'

import type { FuelLogSummaryParams } from '../../domain/dto/fuel-log.payload'
import {
  type ConsumptionResult,
  calculateConsumption,
  calculateEthanolParity,
  sumConsumption,
  sumSingleFuelConsumption
} from '../../domain/fuel-consumption'
import type { FuelLog } from '../../domain/fuel-log.entity'
import { FuelLogRepository } from '../../domain/fuel-log.repository'

export interface FuelTotals {
  count: number
  totalLiters: number
  totalCost: number
  totalReimbursed: number
  netCost: number
  averagePricePerLiter: number | null
  /** Km dos períodos com consumo medido ou estimado */
  distanceKm: number
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** O consumo e o custo por km incluem períodos estimados pelo nível do tanque */
  isConsumptionEstimated: boolean
}

export interface FuelTypeSummary extends FuelTotals {
  fuelType: FuelType
  /** Preço do abastecimento mais recente desse combustível no período */
  /** Do abastecimento mais recente com preço (importados não têm) */
  lastPricePerLiter: number | null
}

export interface FuelLogSummary extends FuelTotals {
  vehicleId: string
  byFuelType: FuelTypeSummary[]
  /**
   * Paridade real do carro (km/L no etanol ÷ km/L na gasolina).
   * Etanol compensa quando o preço dele ÷ o da gasolina fica abaixo desse valor.
   */
  ethanolParity: number | null
}

type Response = Either<VehicleNotFoundError, FuelLogSummary>

interface Entry {
  fuelLog: FuelLog
  consumption: ConsumptionResult
}

@Injectable()
export class GetFuelLogSummaryUseCase {
  constructor(
    private fuelLogRepository: FuelLogRepository,
    private vehicleRepository: VehicleRepository
  ) {}

  async execute({
    userId,
    vehicleId,
    ...period
  }: FuelLogSummaryParams): Promise<Response> {
    const vehicle = await this.vehicleRepository.findById(vehicleId, userId)

    if (!vehicle) {
      return left(new VehicleNotFoundError())
    }

    // O consumo depende dos registros anteriores ao período, então o motor roda sobre todos
    const fuelLogs = await this.fuelLogRepository.findAllByVehicle(
      vehicleId,
      userId
    )
    const consumption = calculateConsumption(
      fuelLogs,
      vehicle.fuelTankCapacityLiters
    )
    const range = toDateRange(period)

    const entries: Entry[] = fuelLogs
      .filter((fuelLog) => isInDateRange(fuelLog.date, range))
      .map((fuelLog) => ({
        fuelLog,
        consumption: consumption.get(fuelLog.id) as ConsumptionResult
      }))

    const fuelTypes = [
      ...new Set(entries.map(({ fuelLog }) => fuelLog.fuelType))
    ]

    const byFuelType = fuelTypes.map((fuelType): FuelTypeSummary => {
      const ofType = entries.filter(
        ({ fuelLog }) => fuelLog.fuelType === fuelType
      )
      const withPrice = ofType.filter(
        ({ fuelLog }) => fuelLog.pricePerLiter !== null
      )
      const latest = withPrice.length
        ? withPrice.reduce((a, b) => (b.fuelLog.date > a.fuelLog.date ? b : a))
        : null

      return {
        fuelType,
        ...totals(ofType, sumSingleFuelConsumption),
        lastPricePerLiter: latest?.fuelLog.pricePerLiter ?? null
      }
    })

    return right({
      vehicleId,
      ...totals(entries, sumConsumption),
      byFuelType,
      ethanolParity: calculateEthanolParity(entries)
    })
  }
}

/** Período atribuído ao combustível do abastecimento que o fecha */
function totals(
  entries: Entry[],
  sumPeriods: typeof sumConsumption
): FuelTotals {
  let totalLiters = 0
  // Custo só dos que têm litros: o preço médio não pode contar os importados sem litros
  let measuredCost = 0
  let totalCost = 0
  let totalReimbursed = 0

  for (const { fuelLog } of entries) {
    if (fuelLog.liters !== null) {
      totalLiters += fuelLog.liters
      measuredCost += fuelLog.totalCost
    }

    totalCost += fuelLog.totalCost
    totalReimbursed += fuelLog.reimbursedAmount
  }

  const periods = sumPeriods(entries)

  return {
    count: entries.length,
    totalLiters: round(totalLiters, 3),
    totalCost: round(totalCost, 2),
    totalReimbursed: round(totalReimbursed, 2),
    netCost: round(Math.max(0, totalCost - totalReimbursed), 2),
    averagePricePerLiter:
      totalLiters > 0 ? round(measuredCost / totalLiters, 3) : null,
    distanceKm: periods.distanceKm,
    consumptionKmPerLiter: periods.consumptionKmPerLiter,
    costPerKm: periods.costPerKm,
    isConsumptionEstimated: periods.isEstimated
  }
}
