import type { PaymentMethod } from '@/core/domain/payment-method'
import type { PeriodFilter } from '@/core/utils/date-range'
import type { FuelType } from '@/modules/vehicles/domain/fuel-type'

export interface CreateFuelLogPayload {
  vehicleId: string
  date: Date
  /** Vazio só nos importados do histórico (o formulário e a API exigem o km) */
  odometerKm: number | null
  fuelType: FuelType
  /** Litros e preço: os dois ou nenhum; sem eles, o `totalCost` é obrigatório */
  liters: number | null
  pricePerLiter: number | null
  /** Sem valor, é `liters * pricePerLiter` */
  totalCost?: number
  /** Valor de ajuda / divisão de combustível recebida (default 0) */
  reimbursedAmount?: number | null
  /** Quem ajudou na divisão (ex.: "Pai, Mãe", "Annalik") */
  sharedWith?: string | null
  isFullTank?: boolean
  /** Ponteiro depois de abastecer (0 a 100), para estimar o consumo sem tanque cheio */
  tankLevelPercent?: number | null
  gasStationName?: string | null
  paymentMethod?: PaymentMethod | null
  notes?: string | null
}

export type UpdateFuelLogPayload = Partial<
  Omit<CreateFuelLogPayload, 'vehicleId'>
>

export interface ListFuelLogsParams extends PeriodFilter {
  userId: string
  vehicleId?: string
  fuelType?: FuelType
}

export interface FuelLogSummaryParams extends PeriodFilter {
  userId: string
  vehicleId: string
}
