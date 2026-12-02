import { PayloadError } from '@/core/domain/errors/payload-error'
import type { FuelType } from '@/modules/vehicles/domain/fuel-type'

import type { NotesMaintenanceItem } from './notes-parser'

/** Combustível de um mês, como confirmado na prévia */
export interface ImportFuelEntry {
  fuelType: FuelType
  totalCost: number
  /** Dias abastecidos; vazio vira um abastecimento no último dia do mês */
  days: number[]
}

export interface ImportHelp {
  name: string
  amount: number
}

export interface ImportMonth {
  year: number
  month: number
  fuels: ImportFuelEntry[]
  /** Só as ajudas que ficaram marcadas na prévia */
  helps: ImportHelp[]
}

/** Abastecimento pronto para gravar: sem km, litros nem preço */
export interface ImportFuelLog {
  date: Date
  fuelType: FuelType
  totalCost: number
  reimbursedAmount: number
  sharedWith: string | null
}

const toCents = (value: number) => Math.round(value * 100)
const fromCents = (cents: number) => cents / 100

/** Divide em partes iguais; os centavos que sobram vão para a última */
export function splitEvenly(total: number, parts: number): number[] {
  const cents = toCents(total)
  const base = Math.floor(cents / parts)

  return Array.from({ length: parts }, (_, index) =>
    fromCents(index === parts - 1 ? cents - base * (parts - 1) : base)
  )
}

/**
 * Divide `total` na proporção de `weights` (em reais, sem perder centavos).
 * Os centavos que sobram vão para a última parte.
 */
export function splitProportionally(
  total: number,
  weights: number[]
): number[] {
  const totalCents = toCents(total)
  const weightCents = weights.map(toCents)
  const weightSum = weightCents.reduce((sum, value) => sum + value, 0)

  if (weightSum === 0) return weights.map(() => 0)

  const shares = weightCents.map((weight) =>
    Math.floor((totalCents * weight) / weightSum)
  )
  const remainder = totalCents - shares.reduce((sum, value) => sum + value, 0)
  shares[shares.length - 1] += remainder

  return shares.map(fromCents)
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * Um abastecimento por dia citado, com o total da linha dividido igualmente.
 * A ajuda do mês é distribuída entre todos os abastecimentos do mês na proporção
 * do valor de cada um, e `sharedWith` junta os nomes (`pai, casa`).
 */
export function expandMonth(month: ImportMonth): ImportFuelLog[] {
  const logs = month.fuels.flatMap((fuel) => {
    const days = fuel.days.length
      ? fuel.days
      : [lastDayOfMonth(month.year, month.month)]

    return splitEvenly(fuel.totalCost, days.length).map((totalCost, index) => ({
      date: new Date(Date.UTC(month.year, month.month - 1, days[index])),
      fuelType: fuel.fuelType,
      totalCost
    }))
  })

  const helpTotal = month.helps.reduce((sum, help) => sum + help.amount, 0)
  const fuelTotal = logs.reduce((sum, log) => sum + log.totalCost, 0)

  if (toCents(helpTotal) > toCents(fuelTotal)) {
    throw new PayloadError(
      `help of ${month.month}/${month.year} must not exceed the fuel total of the month`
    )
  }

  const reimbursed = splitProportionally(
    helpTotal,
    logs.map((log) => log.totalCost)
  )
  const sharedWith =
    month.helps.map((help) => help.name.trim()).join(', ') || null

  return logs
    .map((log, index) => ({
      ...log,
      reimbursedAmount: reimbursed[index] ?? 0,
      sharedWith: (reimbursed[index] ?? 0) > 0 ? sharedWith : null
    }))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
}

/** Título sugerido da manutenção: o primeiro item e quantos mais vieram */
export function suggestMaintenanceTitle(items: NotesMaintenanceItem[]): string {
  if (!items.length) return 'Manutenção'

  const [first, ...rest] = items

  return rest.length
    ? `${first.name} e mais ${rest.length} ${rest.length === 1 ? 'item' : 'itens'}`
    : first.name
}
