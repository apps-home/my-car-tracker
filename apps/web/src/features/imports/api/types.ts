import type { MaintenanceType } from '@/features/maintenances/api/types'
import type { FuelType } from '@/features/vehicles/api/types'

export interface PreviewNotesImportDTO {
  vehicleId: string
  text: string
  /** Ano dos meses que a nota não informa */
  defaultYear: number
}

export interface PreviewFuelEntry {
  line: number
  text: string
  fuelType: FuelType
  totalCost: number
  /** Dias abastecidos; vazio vira um abastecimento no último dia do mês */
  days: number[]
  /** Já existe abastecimento num desses dias com o mesmo valor */
  duplicate: boolean
  hasFutureDate: boolean
}

export interface PreviewHelpEntry {
  line: number
  text: string
  name: string
  amount: number
  /** Sugestão de começar marcada (nome em maiúsculas costuma ser outra despesa) */
  suggested: boolean
}

export interface PreviewMonth {
  year: number
  month: number
  fuels: PreviewFuelEntry[]
  helps: PreviewHelpEntry[]
}

export interface MaintenanceItemEntry {
  name: string
  quantity: number
}

export interface PreviewMaintenance {
  line: number
  /** Dia (00:00 UTC) */
  date: string
  odometerKm: number
  title: string
  items: MaintenanceItemEntry[]
  duplicate: boolean
  isFutureDate: boolean
  isBelowInitialOdometer: boolean
}

export interface IgnoredLine {
  line: number
  text: string
  reason: string
}

export interface NotesImportPreview {
  months: PreviewMonth[]
  maintenances: PreviewMaintenance[]
  ignored: IgnoredLine[]
}

export interface ImportNotesDTO {
  vehicleId: string
  months: {
    year: number
    month: number
    fuels: { fuelType: FuelType; totalCost: number; days: number[] }[]
    helps: { name: string; amount: number }[]
  }[]
  maintenances: {
    /** YYYY-MM-DD */
    date: string
    odometerKm: number
    title: string
    type: MaintenanceType
    items: MaintenanceItemEntry[]
  }[]
}

export interface ImportNotesResponse {
  message: string
  fuelLogs: number
  maintenances: number
}
