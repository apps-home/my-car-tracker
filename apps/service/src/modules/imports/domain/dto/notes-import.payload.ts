import type { MaintenanceType } from '@/modules/maintenances/domain/maintenance-type'

import type { ImportMonth } from '../notes-import'
import type {
  NotesFuelEntry,
  NotesHelpEntry,
  NotesIgnoredLine,
  NotesMaintenanceItem
} from '../notes-parser'

export interface PreviewNotesImportPayload {
  vehicleId: string
  text: string
  /** Ano dos meses que a nota não informa */
  defaultYear: number
}

export interface PreviewFuelEntry extends NotesFuelEntry {
  /** Já existe abastecimento do veículo num desses dias com o mesmo valor */
  duplicate: boolean
  /** Algum dia citado ainda não chegou */
  hasFutureDate: boolean
}

export interface PreviewMonth {
  year: number
  month: number
  fuels: PreviewFuelEntry[]
  helps: NotesHelpEntry[]
}

export interface PreviewMaintenance {
  line: number
  date: Date
  odometerKm: number
  /** Sugestão: primeiro item e quantos mais vieram */
  title: string
  items: NotesMaintenanceItem[]
  /** Já existe manutenção do veículo no mesmo dia e km */
  duplicate: boolean
  isFutureDate: boolean
  /** Km abaixo do km inicial do veículo: a gravação recusa */
  isBelowInitialOdometer: boolean
}

export interface NotesImportPreview {
  months: PreviewMonth[]
  maintenances: PreviewMaintenance[]
  ignored: NotesIgnoredLine[]
}

export interface ImportMaintenancePayload {
  date: Date
  odometerKm: number
  title: string
  type?: MaintenanceType
  items: NotesMaintenanceItem[]
}

export interface ImportNotesPayload {
  vehicleId: string
  months: ImportMonth[]
  maintenances: ImportMaintenancePayload[]
}

export interface ImportNotesResult {
  fuelLogs: number
  maintenances: number
}
