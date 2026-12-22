import type {
  CreateResponse,
  FuelType,
  MutationResponse
} from '@/features/vehicles/api/types'
import type { PaymentMethod } from '@/shared/utils/payment-methods'

export type { CreateResponse, MutationResponse }

export interface FuelLog {
  id: string
  vehicleId: string
  /** Dia do abastecimento (00:00 UTC) */
  date: string
  /** Vazio nos importados do Notes, que só têm o valor */
  odometerKm: number | null
  fuelType: FuelType
  liters: number | null
  pricePerLiter: number | null
  totalCost: number
  reimbursedAmount: number
  sharedWith: string | null
  netCost: number
  isFullTank: boolean
  /** Ponteiro depois de abastecer (0 a 100); vazio no tanque cheio ou sem leitura */
  tankLevelPercent: number | null
  gasStationName: string | null
  paymentMethod: PaymentMethod | null
  distanceDrivenKm: number | null
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** Consumo estimado pelo nível do tanque, sem dois tanques cheios */
  isConsumptionEstimated: boolean
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateFuelLogDTO {
  vehicleId: string
  /** YYYY-MM-DD */
  date: string
  odometerKm: number
  fuelType: FuelType
  liters: number
  pricePerLiter: number
  totalCost?: number
  reimbursedAmount?: number | null
  sharedWith?: string | null
  isFullTank?: boolean
  tankLevelPercent?: number | null
  gasStationName?: string | null
  paymentMethod?: PaymentMethod | null
  notes?: string | null
}

/** Em importados, km, litros e preço podem ser enviados como `null` (continuam vazios) */
export type UpdateFuelLogDTO = Partial<
  Omit<
    CreateFuelLogDTO,
    'vehicleId' | 'odometerKm' | 'liters' | 'pricePerLiter'
  >
> & {
  odometerKm?: number | null
  liters?: number | null
  pricePerLiter?: number | null
}

export interface PeriodParams {
  year?: number
  month?: number
  /** YYYY-MM-DD */
  from?: string
  /** YYYY-MM-DD, inclusivo */
  to?: string
}

export interface ListFuelLogsParams extends PeriodParams {
  vehicleId?: string
  fuelType?: FuelType
}

export interface FuelLogSummaryParams extends PeriodParams {
  vehicleId: string
}

export interface FuelTotals {
  count: number
  totalLiters: number
  totalCost: number
  totalReimbursed: number
  netCost: number
  averagePricePerLiter: number | null
  distanceKm: number
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** O consumo e o custo por km incluem períodos estimados */
  isConsumptionEstimated: boolean
}

export interface FuelTypeSummary extends FuelTotals {
  fuelType: FuelType
  /** Do abastecimento mais recente com preço (importados não têm) */
  lastPricePerLiter: number | null
}

export interface FuelLogSummary extends FuelTotals {
  vehicleId: string
  byFuelType: FuelTypeSummary[]
  /** km/L no etanol ÷ km/L na gasolina, com o histórico real do carro */
  ethanolParity: number | null
}
