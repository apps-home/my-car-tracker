'use client'

import { parseAsString, useQueryState } from 'nuqs'

import { ALL_MONTHS, parseMonth } from '@/shared/utils/month-options'
import { ALL_YEARS, parseYear } from '@/shared/utils/year-options'

export const CURRENT_YEAR = 'current'
export const CURRENT_MONTH = 'current'

interface PeriodFilterOptions {
  /** Ano inicial: `CURRENT_YEAR` (padrão) ou `ALL_YEARS` */
  defaultYear?: typeof CURRENT_YEAR | typeof ALL_YEARS
  /** Mês inicial: `CURRENT_MONTH` (padrão) ou `ALL_MONTHS` */
  defaultMonth?: typeof CURRENT_MONTH | typeof ALL_MONTHS
}

/**
 * Ano e mês na URL (`?year=` e `?month=`). O mês só filtra dentro de um ano,
 * como o `toDateRange` da API, então escolher "Todos os anos" limpa o mês.
 */
export function usePeriodFilter({
  defaultYear = CURRENT_YEAR,
  defaultMonth = CURRENT_MONTH
}: PeriodFilterOptions = {}) {
  const now = new Date()

  const [year, setYearState] = useQueryState(
    'year',
    parseAsString.withDefault(
      defaultYear === CURRENT_YEAR ? String(now.getFullYear()) : ALL_YEARS
    )
  )
  const [month, setMonthState] = useQueryState(
    'month',
    parseAsString.withDefault(
      defaultMonth === CURRENT_MONTH ? String(now.getMonth() + 1) : ALL_MONTHS
    )
  )

  const hasYear = year !== ALL_YEARS

  function setYear(value: string) {
    setYearState(value)

    if (value === ALL_YEARS) {
      setMonthState(null)
    }
  }

  return {
    year,
    month,
    hasYear,
    setYear,
    setMonth: setMonthState,
    period: {
      year: parseYear(year),
      month: hasYear ? parseMonth(month) : undefined
    }
  }
}

export type PeriodFilterState = ReturnType<typeof usePeriodFilter>
