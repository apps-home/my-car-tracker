'use client'

import { Button } from '@lib/ui/components/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@lib/ui/components/dropdown-menu'
import { MoreVertical, Pause, Pencil, Play, Trash2, Wrench } from 'lucide-react'

import type { Schedule } from '../../api/types'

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
      <DropdownMenuContent align="end" className="w-44 p-1">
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
