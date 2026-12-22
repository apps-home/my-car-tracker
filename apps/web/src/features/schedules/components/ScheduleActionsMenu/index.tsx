'use client'

import { Button } from '@lib/ui/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@lib/ui/components/dropdown-menu'
import {
  Bell,
  BellOff,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Trash2,
  Wrench
} from 'lucide-react'

import { todayDateInputValue } from '@/shared/utils/format-date'

import type { Schedule } from '../../api/types'
import { useUpdateSchedule } from '../../hooks/use-schedules'
import { activeSnooze } from '../../utils/schedule-labels'

const SNOOZE_DAYS = [7, 30]

function daysFromToday(days: number) {
  const date = new Date(`${todayDateInputValue()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)

  return date.toISOString().slice(0, 10)
}

interface ScheduleActionsMenuProps {
  schedule: Schedule
  onRegister?: () => void
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
}

/** Menu "⋮" do plano; `onRegister` só entra onde não há botão de registrar à vista */
export function ScheduleActionsMenu({
  schedule,
  onRegister,
  onEdit,
  onToggleActive,
  onDelete
}: ScheduleActionsMenuProps) {
  const { mutate: updateSchedule } = useUpdateSchedule()
  const isSnoozed = !!activeSnooze(schedule)

  function snooze(snoozedUntil: string | null) {
    updateSchedule({ id: schedule.id, dto: { snoozedUntil } })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ações de ${schedule.title}`}
          />
        }
      >
        <MoreVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 p-1">
        {onRegister && (
          <DropdownMenuItem onClick={onRegister} className="gap-2 py-2">
            <Wrench /> Registrar execução
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onEdit} className="gap-2 py-2">
          <Pencil /> Editar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onToggleActive} className="gap-2 py-2">
          {schedule.isActive ? (
            <>
              <Pause /> Pausar
            </>
          ) : (
            <>
              <Play /> Reativar
            </>
          )}
        </DropdownMenuItem>
        {schedule.isActive && isSnoozed && (
          <DropdownMenuItem onClick={() => snooze(null)} className="gap-2 py-2">
            <Bell /> Retomar lembretes
          </DropdownMenuItem>
        )}
        {schedule.isActive &&
          !isSnoozed &&
          schedule.alertStatus === 'OVERDUE' &&
          SNOOZE_DAYS.map((days) => (
            <DropdownMenuItem
              key={days}
              onClick={() => snooze(daysFromToday(days))}
              className="gap-2 py-2"
            >
              <BellOff /> Adiar lembrete {days} dias
            </DropdownMenuItem>
          ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="gap-2 py-2 text-destructive"
        >
          <Trash2 /> Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
