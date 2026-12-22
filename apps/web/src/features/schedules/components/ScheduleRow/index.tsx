'use client'

import { cn } from '@lib/ui/lib/utils'

import { formatDate } from '@/shared/utils/format-date'

import type { Schedule } from '../../api/types'
import {
  describeDue,
  describeForecast,
  describeInterval
} from '../../utils/schedule-labels'
import { ScheduleActionsMenu } from '../ScheduleActionsMenu'
import { pickProgress } from '../ScheduleCard'

interface ScheduleRowProps {
  schedule: Schedule
  onRegister: () => void
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
}

function describeNext(schedule: Schedule) {
  return [
    schedule.nextDueDate && formatDate(schedule.nextDueDate),
    schedule.nextDueOdometerKm !== null &&
      `${schedule.nextDueOdometerKm.toLocaleString('pt-BR')} km`
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Linha compacta para os planos em dia (e pausados): tudo à vista, sem card */
export function ScheduleRow({
  schedule,
  onRegister,
  onEdit,
  onToggleActive,
  onDelete
}: ScheduleRowProps) {
  const { main } = pickProgress(schedule)
  const forecast = schedule.isActive ? describeForecast(schedule) : null
  const percent = Math.min(100, Math.max(0, main?.percent ?? 0))

  return (
    <li
      data-slot="schedule-row"
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.2fr)_minmax(0,1.1fr)_7rem_auto]',
        !schedule.isActive && 'opacity-60'
      )}
    >
      <div className="min-w-0">
        <p className="break-words font-medium text-sm">{schedule.title}</p>
        <p className="text-muted-foreground text-xs">
          {schedule.isActive
            ? describeDue(schedule)
            : 'Pausado (não gera alertas)'}
        </p>
        {forecast && (
          <p className="text-muted-foreground text-xs">{forecast}</p>
        )}
      </div>

      <div className="col-start-2 row-start-1 md:col-start-5">
        <ScheduleActionsMenu
          schedule={schedule}
          onRegister={onRegister}
          onEdit={onEdit}
          onToggleActive={onToggleActive}
          onDelete={onDelete}
        />
      </div>

      <p className="col-span-2 text-muted-foreground text-xs md:col-span-1 md:col-start-2 md:row-start-1">
        A cada {describeInterval(schedule)}
      </p>

      <p className="col-span-2 text-muted-foreground text-xs md:col-span-1 md:col-start-3 md:row-start-1">
        {describeNext(schedule)}
      </p>

      {main && (
        <div
          className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted md:col-span-1 md:col-start-4 md:row-start-1"
          role="progressbar"
          aria-label={`Progresso de ${schedule.title}`}
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${percent}%` }}
          />
        </div>
      )}
    </li>
  )
}
