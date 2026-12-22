import { round } from '@/core/utils/round'
import type { FuelType } from '@/modules/vehicles/domain/fuel-type'

/** Dados de um abastecimento que o motor de consumo precisa */
export interface ConsumptionInput {
  id: string
  date: Date
  fuelType: FuelType
  /** Sem km (importados), o abastecimento fica fora do cálculo */
  odometerKm: number | null
  /** Com km mas sem litros, o período em andamento não tem como ser medido */
  liters: number | null
  totalCost: number
  isFullTank: boolean
  /** Ponteiro depois de abastecer (0 a 100); num tanque cheio vale 100 */
  tankLevelPercent: number | null
}

export interface ConsumptionResult {
  distanceDrivenKm: number | null
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** Litros gastos no período fechado por este abastecimento */
  periodLiters: number | null
  /** Custo dos litros gastos no período fechado por este abastecimento */
  periodCost: number | null
  /** Veio do nível do tanque, e não de dois tanques cheios */
  isEstimated: boolean
  /** Estimado com mais de um combustível no período: não diz o consumo de nenhum deles */
  isMixedFuel: boolean
  /** Tanque cheio cujo período exato já inclui esta estimativa (não somar os dois) */
  coveredBy: string | null
}

const EMPTY: ConsumptionResult = {
  distanceDrivenKm: null,
  consumptionKmPerLiter: null,
  costPerKm: null,
  periodLiters: null,
  periodCost: null,
  isEstimated: false,
  isMixedFuel: false,
  coveredBy: null
}

/**
 * Consumo mínimo, em fração do tanque, para fechar uma estimativa. O ponteiro erra
 * alguns litros: num trecho curto demais, esse erro seria maior que o próprio consumo.
 */
const MIN_ESTIMATED_TANK_FRACTION = 0.25

const GASOLINE_TYPES: FuelType[] = [
  'GASOLINE_COMMON',
  'GASOLINE_ADDITIVE',
  'GASOLINE_PREMIUM'
]

type Measured<T> = T & { odometerKm: number }

function hasOdometer<T extends Pick<ConsumptionInput, 'odometerKm'>>(
  log: T
): log is Measured<T> {
  return log.odometerKm !== null
}

/** Ordem cronológica do veículo: odômetro e, no empate, data */
export function compareByOdometer(
  a: Measured<Pick<ConsumptionInput, 'odometerKm' | 'date' | 'id'>>,
  b: Measured<Pick<ConsumptionInput, 'odometerKm' | 'date' | 'id'>>
): number {
  return (
    a.odometerKm - b.odometerKm ||
    a.date.getTime() - b.date.getTime() ||
    a.id.localeCompare(b.id)
  )
}

/**
 * Recalcula o consumo de todos os abastecimentos de um veículo.
 *
 * Um tanque cheio fecha o período iniciado no tanque cheio anterior:
 * distância = odômetro atual - odômetro do tanque cheio anterior, e litros e custo
 * somam os parciais do período mais o próprio abastecimento. Parciais, o primeiro
 * tanque cheio e períodos sem distância ficam sem consumo.
 *
 * Sem km o abastecimento fica de fora. Com km mas sem litros, ele não tem como
 * entrar na conta: um tanque cheio assim só abre o próximo período, e um parcial
 * assim interrompe o período até o próximo tanque cheio.
 *
 * Quem fica sem consumo exato recebe uma estimativa pelo nível do tanque, quando o
 * veículo tem a capacidade cadastrada (ver `estimateByTankLevel`).
 */
export function calculateConsumption(
  logs: ConsumptionInput[],
  tankCapacityLiters: number | null = null
): Map<string, ConsumptionResult> {
  const results = calculateExactConsumption(logs)

  if (!tankCapacityLiters) return results

  const estimates = estimateByTankLevel(logs, tankCapacityLiters)
  // Estimativas desde o último tanque cheio: o próximo período exato inclui todas
  let sinceFullTank: string[] = []

  for (const log of logs.filter(hasOdometer).sort(compareByOdometer)) {
    const isExact = results.get(log.id)?.distanceDrivenKm != null
    const estimate = estimates.get(log.id)

    if (isExact) {
      for (const id of sinceFullTank) {
        results.set(id, {
          ...(results.get(id) as ConsumptionResult),
          coveredBy: log.id
        })
      }
    } else if (estimate) {
      results.set(log.id, estimate)
    }

    if (log.isFullTank) {
      sinceFullTank = []
    } else if (estimate) {
      sinceFullTank.push(log.id)
    }
  }

  return results
}

function calculateExactConsumption(
  logs: ConsumptionInput[]
): Map<string, ConsumptionResult> {
  const results = new Map<string, ConsumptionResult>()

  let previousFullOdometerKm: number | null = null
  let periodLiters = 0
  let periodCost = 0

  for (const log of logs) {
    if (!hasOdometer(log)) {
      results.set(log.id, EMPTY)
    }
  }

  for (const log of logs.filter(hasOdometer).sort(compareByOdometer)) {
    if (log.liters === null) {
      results.set(log.id, EMPTY)
      previousFullOdometerKm = log.isFullTank ? log.odometerKm : null
      periodLiters = 0
      periodCost = 0
      continue
    }

    if (previousFullOdometerKm === null) {
      results.set(log.id, EMPTY)

      if (log.isFullTank) {
        previousFullOdometerKm = log.odometerKm
      }

      continue
    }

    periodLiters += log.liters
    periodCost += log.totalCost

    if (!log.isFullTank) {
      results.set(log.id, EMPTY)
      continue
    }

    const distanceDrivenKm: number = log.odometerKm - previousFullOdometerKm

    results.set(
      log.id,
      distanceDrivenKm > 0
        ? {
            ...EMPTY,
            distanceDrivenKm,
            consumptionKmPerLiter: round(distanceDrivenKm / periodLiters, 2),
            costPerKm: round(periodCost / distanceDrivenKm, 4),
            periodLiters: round(periodLiters, 3),
            periodCost: round(periodCost, 2)
          }
        : EMPTY
    )

    previousFullOdometerKm = log.odometerKm
    periodLiters = 0
    periodCost = 0
  }

  return results
}

/**
 * Estima o consumo entre dois abastecimentos com o nível do tanque conhecido:
 * litros gastos = nível no início + litros abastecidos no período - nível no fim.
 *
 * Um abastecimento sem nível só soma os litros, e o período segue até o próximo com
 * nível. O mesmo vale para períodos curtos demais (`MIN_ESTIMATED_TANK_FRACTION`).
 */
function estimateByTankLevel(
  logs: ConsumptionInput[],
  tankCapacityLiters: number
): Map<string, ConsumptionResult> {
  const estimates = new Map<string, ConsumptionResult>()

  // O GNV tem cilindro próprio: o ponteiro do tanque não explica os km rodados com ele
  if (logs.some((log) => log.fuelType === 'GNV')) return estimates

  let start: { odometerKm: number; liters: number; fuel: string } | null = null
  let addedLiters = 0
  let addedCost = 0
  let isMixedFuel = false

  for (const log of logs.filter(hasOdometer).sort(compareByOdometer)) {
    const levelPercent = log.isFullTank ? 100 : log.tankLevelPercent
    const levelLiters =
      levelPercent === null ? null : (levelPercent / 100) * tankCapacityLiters
    const fuel = fuelFamily(log.fuelType)

    let closesPeriod = start === null || log.liters === null || log.isFullTank

    if (start !== null && log.liters !== null) {
      addedLiters += log.liters
      addedCost += log.totalCost
      isMixedFuel ||= fuel !== start.fuel

      if (levelLiters === null) continue

      const distanceDrivenKm: number = log.odometerKm - start.odometerKm
      const usedLiters: number = start.liters + addedLiters - levelLiters

      if (
        distanceDrivenKm > 0 &&
        usedLiters >= tankCapacityLiters * MIN_ESTIMATED_TANK_FRACTION
      ) {
        const usedCost = usedLiters * (addedCost / addedLiters)

        estimates.set(log.id, {
          distanceDrivenKm,
          consumptionKmPerLiter: round(distanceDrivenKm / usedLiters, 2),
          costPerKm: round(usedCost / distanceDrivenKm, 4),
          periodLiters: round(usedLiters, 3),
          periodCost: round(usedCost, 2),
          isEstimated: true,
          isMixedFuel,
          coveredBy: null
        })
        closesPeriod = true
      }
    }

    if (!closesPeriod) continue

    start =
      levelLiters === null
        ? null
        : { odometerKm: log.odometerKm, liters: levelLiters, fuel }
    addedLiters = 0
    addedCost = 0
    isMixedFuel = false
  }

  return estimates
}

function fuelFamily(fuelType: FuelType): string {
  return GASOLINE_TYPES.includes(fuelType) ? 'GASOLINE' : fuelType
}

export interface ConsumptionEntry {
  fuelLog: Pick<ConsumptionInput, 'id' | 'fuelType'>
  consumption: ConsumptionResult
}

export interface ConsumptionTotals {
  distanceKm: number
  periodCost: number
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** Pelo menos um dos períodos somados é estimado */
  isEstimated: boolean
}

/**
 * Soma os períodos sem contar o mesmo trecho duas vezes: a estimativa sai quando o
 * período exato que a inclui também está em `entries`.
 */
export function sumConsumption(entries: ConsumptionEntry[]): ConsumptionTotals {
  const ids = new Set(entries.map(({ fuelLog }) => fuelLog.id))

  let distanceKm = 0
  let periodLiters = 0
  let periodCost = 0
  let isEstimated = false

  for (const { consumption } of entries) {
    if (consumption.distanceDrivenKm === null) continue
    if (consumption.coveredBy && ids.has(consumption.coveredBy)) continue

    distanceKm += consumption.distanceDrivenKm
    periodLiters += consumption.periodLiters ?? 0
    periodCost += consumption.periodCost ?? 0
    isEstimated ||= consumption.isEstimated
  }

  return {
    distanceKm,
    periodCost,
    consumptionKmPerLiter:
      periodLiters > 0 ? round(distanceKm / periodLiters, 2) : null,
    costPerKm: distanceKm > 0 ? round(periodCost / distanceKm, 4) : null,
    isEstimated
  }
}

/** Consumo de um combustível: deixa de fora as estimativas com mistura */
export function sumSingleFuelConsumption(
  entries: ConsumptionEntry[]
): ConsumptionTotals {
  return sumConsumption(
    entries.filter(({ consumption }) => !consumption.isMixedFuel)
  )
}

/** km/L no etanol ÷ km/L na gasolina */
export function calculateEthanolParity(
  entries: ConsumptionEntry[]
): number | null {
  const ethanol = sumSingleFuelConsumption(
    entries.filter(({ fuelLog }) => fuelLog.fuelType === 'ETHANOL')
  ).consumptionKmPerLiter
  const gasoline = sumSingleFuelConsumption(
    entries.filter(({ fuelLog }) => GASOLINE_TYPES.includes(fuelLog.fuelType))
  ).consumptionKmPerLiter

  return ethanol && gasoline ? round(ethanol / gasoline, 3) : null
}

/**
 * O odômetro precisa crescer com a data: um abastecimento mais antigo não pode ter
 * km maior, nem um mais novo km menor. Devolve o primeiro registro em conflito.
 */
export function findOdometerConflict<
  T extends Pick<ConsumptionInput, 'id' | 'date' | 'odometerKm'>
>(logs: T[], candidate: Pick<T, 'id' | 'date' | 'odometerKm'>): T | null {
  const candidateKm = candidate.odometerKm

  if (candidateKm === null) return null

  return (
    logs.find(
      (log) =>
        log.id !== candidate.id &&
        log.odometerKm !== null &&
        ((log.date < candidate.date && log.odometerKm > candidateKm) ||
          (log.date > candidate.date && log.odometerKm < candidateKm))
    ) ?? null
  )
}
