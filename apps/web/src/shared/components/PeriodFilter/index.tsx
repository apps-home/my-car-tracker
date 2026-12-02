'use client'

import { FilterSelect } from '@lib/ui/components/FilterSelect'

import type { PeriodFilterState } from '@/shared/hooks/use-period-filter'
import { monthOptions } from '@/shared/utils/month-options'
import { yearOptions } from '@/shared/utils/year-options'

interface PeriodFilterProps {
  filter: PeriodFilterState
}

/** Seletores de ano e mês; o de mês só aparece com um ano escolhido */
export function PeriodFilter({ filter }: PeriodFilterProps) {
  return (
    <>
      <FilterSelect
        value={filter.year}
        onChange={filter.setYear}
        options={yearOptions()}
      />
      {filter.hasYear && (
        <FilterSelect
          value={filter.month}
          onChange={filter.setMonth}
          options={monthOptions()}
        />
      )}
    </>
  )
}
