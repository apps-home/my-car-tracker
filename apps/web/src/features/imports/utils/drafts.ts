import type { MaintenanceType } from '@/features/maintenances/api/types'
import type { FuelType } from '@/features/vehicles/api/types'
import { formatCurrencyInput } from '@/shared/utils/format-currency-input'
import { toDateInputValue } from '@/shared/utils/format-date'
import { parseValue } from '@/shared/utils/parse-value'

import type {
  ImportNotesDTO,
  NotesImportPreview,
  PreviewFuelEntry,
  PreviewMaintenance
} from '../api/types'

export interface FuelDraft {
  key: string
  source: PreviewFuelEntry
  selected: boolean
  fuelType: FuelType
  /** Valor digitado (máscara de R$) */
  totalCost: string
  /** Dias separados por vírgula */
  days: string
}

export interface HelpDraft {
  key: string
  text: string
  name: string
  amount: number
  selected: boolean
}

export interface MonthDraft {
  key: string
  year: number
  month: number
  fuels: FuelDraft[]
  helps: HelpDraft[]
}

export interface MaintenanceDraft {
  key: string
  source: PreviewMaintenance
  selected: boolean
  title: string
  type: MaintenanceType
}

export interface ImportDrafts {
  months: MonthDraft[]
  maintenances: MaintenanceDraft[]
}

function toCurrencyInput(value: number) {
  return formatCurrencyInput(value.toFixed(2))
}

/** Duplicados, datas futuras e km abaixo do inicial começam desmarcados */
export function toDrafts(preview: NotesImportPreview): ImportDrafts {
  return {
    months: preview.months.map((month) => ({
      key: `${month.year}-${month.month}`,
      year: month.year,
      month: month.month,
      fuels: month.fuels.map((fuel) => ({
        key: `fuel-${fuel.line}`,
        source: fuel,
        selected: !fuel.duplicate && !fuel.hasFutureDate,
        fuelType: fuel.fuelType,
        totalCost: toCurrencyInput(fuel.totalCost),
        days: fuel.days.join(', ')
      })),
      helps: month.helps.map((help) => ({
        key: `help-${help.line}`,
        text: help.text,
        name: help.name,
        amount: help.amount,
        selected: help.suggested
      }))
    })),
    maintenances: preview.maintenances.map((maintenance) => ({
      key: `maintenance-${maintenance.line}`,
      source: maintenance,
      selected:
        !maintenance.duplicate &&
        !maintenance.isFutureDate &&
        !maintenance.isBelowInitialOdometer,
      title: maintenance.title,
      type: 'PREVENTIVE'
    }))
  }
}

function lastDayOfMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** `1, 8, 15` → [1, 8, 15]; `null` quando algum dia não existe no mês */
export function parseDays(
  text: string,
  year: number,
  month: number
): number[] | null {
  const days = text
    .split(/[,;\s]+/)
    .filter(Boolean)
    .map(Number)
  const lastDay = lastDayOfMonth(year, month)

  if (days.some((day) => !Number.isInteger(day) || day < 1 || day > lastDay)) {
    return null
  }

  return [...new Set(days)].sort((a, b) => a - b)
}

export interface MonthTotals {
  fuel: number
  help: number
  /** Quantos abastecimentos o mês vai gerar */
  count: number
  error: string | null
}

/** Totais do que está marcado no mês e o motivo de não poder importar, se houver */
export function monthTotals(month: MonthDraft): MonthTotals {
  let fuel = 0
  let count = 0
  let error: string | null = null

  for (const draft of month.fuels.filter((item) => item.selected)) {
    const value = parseValue(draft.totalCost)
    const days = parseDays(draft.days, month.year, month.month)

    if (value <= 0) {
      error = 'Informe o valor de cada combustível marcado'
    } else if (days === null) {
      error = 'Algum dia informado não existe no mês'
    }

    fuel += value
    count += days?.length || 1
  }

  const help = month.helps
    .filter((item) => item.selected)
    .reduce((sum, item) => sum + item.amount, 0)

  if (!error && help > 0 && Math.round(help * 100) > Math.round(fuel * 100)) {
    error = 'A ajuda marcada passa do combustível do mês'
  }

  return { fuel, help, count, error }
}

export function hasErrors(drafts: ImportDrafts): boolean {
  return (
    drafts.months.some((month) => monthTotals(month).error !== null) ||
    drafts.maintenances.some((item) => item.selected && !item.title.trim())
  )
}

export function countSelected(drafts: ImportDrafts) {
  return {
    fuelLogs: drafts.months.reduce(
      (sum, month) => sum + monthTotals(month).count,
      0
    ),
    maintenances: drafts.maintenances.filter((item) => item.selected).length
  }
}

/** Só o que ficou marcado; meses sem combustível marcado ficam de fora */
export function toImportDTO(
  vehicleId: string,
  drafts: ImportDrafts
): ImportNotesDTO {
  return {
    vehicleId,
    months: drafts.months
      .map((month) => ({
        year: month.year,
        month: month.month,
        fuels: month.fuels
          .filter((item) => item.selected)
          .map((item) => ({
            fuelType: item.fuelType,
            totalCost: parseValue(item.totalCost),
            days: parseDays(item.days, month.year, month.month) ?? []
          })),
        helps: month.helps
          .filter((item) => item.selected)
          .map(({ name, amount }) => ({ name, amount }))
      }))
      .filter((month) => month.fuels.length > 0),
    maintenances: drafts.maintenances
      .filter((item) => item.selected)
      .map((item) => ({
        date: toDateInputValue(item.source.date),
        odometerKm: item.source.odometerKm,
        title: item.title.trim(),
        type: item.type,
        items: item.source.items
      }))
  }
}
