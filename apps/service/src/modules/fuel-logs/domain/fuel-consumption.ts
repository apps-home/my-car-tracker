import { round } from '@/core/utils/round'

/** Dados de um abastecimento que o motor de consumo precisa */
export interface ConsumptionInput {
  id: string
  date: Date
  /** Sem km (importados), o abastecimento fica fora do cálculo */
  odometerKm: number | null
  /** Com km mas sem litros, o período em andamento não tem como ser medido */
  liters: number | null
  totalCost: number
  isFullTank: boolean
}

export interface ConsumptionResult {
  distanceDrivenKm: number | null
  consumptionKmPerLiter: number | null
  costPerKm: number | null
  /** Litros do período fechado por este tanque cheio (parciais intermediários incluídos) */
  periodLiters: number | null
  /** Custo do período fechado por este tanque cheio (parciais intermediários incluídos) */
  periodCost: number | null
}

const EMPTY: ConsumptionResult = {
  distanceDrivenKm: null,
  consumptionKmPerLiter: null,
  costPerKm: null,
  periodLiters: null,
  periodCost: null
}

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
 */
export function calculateConsumption(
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
