'use client'

import { Badge } from '@lib/ui/components/badge'
import { Button } from '@lib/ui/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@lib/ui/components/dropdown-menu'
import { cn } from '@lib/ui/lib/utils'
import { MoreVertical, Pencil, Trash2 } from 'lucide-react'

import { FUEL_TYPE_LABELS } from '@/features/vehicles/utils/fuel-type-labels'
import { formatCurrency } from '@/shared/utils/format-currency'
import { formatDate } from '@/shared/utils/format-date'
import { formatDecimal, formatKm } from '@/shared/utils/format-number'
import { MONTH_NAMES } from '@/shared/utils/month-names'

import type { FuelLog } from '../../api/types'
import { formatTankLevel } from '../../utils/tank-level'

interface FuelLogListProps {
  fuelLogs: FuelLog[]
  onEdit: (fuelLog: FuelLog) => void
  onDelete: (fuelLog: FuelLog) => void
}

interface MonthGroup {
  key: string
  label: string
  total: number
  fuelLogs: FuelLog[]
}

/** Agrupa por mês (datas em UTC), mantendo a ordem recebida da API */
function groupByMonth(fuelLogs: FuelLog[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>()

  for (const fuelLog of fuelLogs) {
    const date = new Date(fuelLog.date)
    const key = `${date.getUTCFullYear()}-${date.getUTCMonth()}`
    let group = groups.get(key)

    if (!group) {
      group = {
        key,
        label: `${MONTH_NAMES[date.getUTCMonth()]} de ${date.getUTCFullYear()}`,
        total: 0,
        fuelLogs: []
      }
      groups.set(key, group)
    }

    group.total += fuelLog.totalCost
    group.fuelLogs.push(fuelLog)
  }

  return [...groups.values()]
}

export function FuelLogList({ fuelLogs, onEdit, onDelete }: FuelLogListProps) {
  return (
    <div data-slot="fuel-log-list" className="flex flex-col gap-4">
      {groupByMonth(fuelLogs).map((group) => (
        <section key={group.key} className="flex flex-col gap-1.5">
          <header className="flex items-baseline justify-between px-1 text-xs">
            <h2 className="font-medium">{group.label}</h2>
            <span className="text-muted-foreground tabular-nums">
              {group.fuelLogs.length}{' '}
              {group.fuelLogs.length === 1 ? 'abastecimento' : 'abastecimentos'}{' '}
              ·{' '}
              <span className="font-semibold text-foreground">
                {formatCurrency(group.total)}
              </span>
            </span>
          </header>
          <ul className="divide-y rounded-lg border bg-card">
            {group.fuelLogs.map((fuelLog) => (
              <FuelLogItem
                key={fuelLog.id}
                fuelLog={fuelLog}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function FuelLogItem({
  fuelLog,
  onEdit,
  onDelete
}: {
  fuelLog: FuelLog
  onEdit: (fuelLog: FuelLog) => void
  onDelete: (fuelLog: FuelLog) => void
}) {
  // Importados do Notes só têm data, combustível e valor
  const isImported = fuelLog.odometerKm === null || fuelLog.liters === null

  return (
    <li className="flex items-start gap-3 p-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-sm">
            {formatCurrency(fuelLog.totalCost)}
          </span>
          <Badge variant="outline">{FUEL_TYPE_LABELS[fuelLog.fuelType]}</Badge>
          {isImported ? (
            <Badge variant="secondary">Importado · sem km</Badge>
          ) : (
            !fuelLog.isFullTank && (
              <Badge variant="secondary">
                Parcial
                {fuelLog.tankLevelPercent !== null &&
                  ` · ${formatTankLevel(fuelLog.tankLevelPercent)}`}
              </Badge>
            )
          )}
          {fuelLog.reimbursedAmount > 0 && (
            <Badge variant="secondary">Dividido</Badge>
          )}
        </div>
        {fuelLog.reimbursedAmount > 0 && (
          <p className="text-xs">
            Seu bolso:{' '}
            <span className="font-medium tabular-nums">
              {formatCurrency(fuelLog.netCost)}
            </span>
            <span className="text-muted-foreground">
              {' '}
              · ajuda de {formatCurrency(fuelLog.reimbursedAmount)}
              {fuelLog.sharedWith && ` (${fuelLog.sharedWith})`}
            </span>
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          {[
            formatDate(fuelLog.date),
            fuelLog.odometerKm !== null && formatKm(fuelLog.odometerKm),
            fuelLog.liters !== null &&
              fuelLog.pricePerLiter !== null &&
              `${formatDecimal(fuelLog.liters, 2)} L a ${formatCurrency(fuelLog.pricePerLiter)}`
          ]
            .filter(Boolean)
            .join(' · ')}
          {fuelLog.gasStationName && ` · ${fuelLog.gasStationName}`}
          {fuelLog.notes && ` · ${fuelLog.notes}`}
        </p>
        {fuelLog.consumptionKmPerLiter !== null && (
          <Consumption
            fuelLog={fuelLog}
            className="flex items-baseline gap-2 sm:hidden"
          />
        )}
      </div>
      <Consumption
        fuelLog={fuelLog}
        className="hidden flex-col items-end gap-0.5 text-right sm:flex"
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon-sm" aria-label="Ações" />}
        >
          <MoreVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36 p-1">
          <DropdownMenuItem
            onClick={() => onEdit(fuelLog)}
            className="gap-2 py-2"
          >
            <Pencil /> Editar
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => onDelete(fuelLog)}
            className="gap-2 py-2 text-destructive"
          >
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

function Consumption({
  fuelLog,
  className
}: {
  fuelLog: FuelLog
  className?: string
}) {
  if (fuelLog.consumptionKmPerLiter === null) {
    return (
      <span className={cn('text-muted-foreground text-xs', className)}>—</span>
    )
  }

  return (
    <div className={className}>
      <span className="font-semibold text-primary text-sm tabular-nums">
        {fuelLog.isConsumptionEstimated && '≈ '}
        {formatDecimal(fuelLog.consumptionKmPerLiter)} km/L
      </span>
      <span className="text-muted-foreground text-xs">
        {fuelLog.isConsumptionEstimated && 'Estimado · '}
        {formatKm(fuelLog.distanceDrivenKm ?? 0)}
        {fuelLog.costPerKm !== null &&
          ` · ${formatCurrency(fuelLog.costPerKm)}/km`}
      </span>
    </div>
  )
}
