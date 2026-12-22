'use client'

import { Button } from '@lib/ui/components/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@lib/ui/components/card'
import { cn } from '@lib/ui/lib/utils'
import { CalendarClock, Gauge, Wrench } from 'lucide-react'

import { formatDate } from '@/shared/utils/format-date'

import type { Schedule, ScheduleAlertStatus } from '../../api/types'
import {
  activeSnooze,
  describeDue,
  describeForecast,
  describeInterval
} from '../../utils/schedule-labels'
import { ScheduleActionsMenu } from '../ScheduleActionsMenu'
import { ScheduleStatusBadge } from '../ScheduleStatusBadge'

const BAR_COLORS: Record<ScheduleAlertStatus, string> = {
  ON_TRACK: 'bg-primary',
  DUE_SOON: 'bg-chart-4',
  OVERDUE: 'bg-destructive'
}

// Contorno e fundo do card: chama atenção para o que está vencendo
const CARD_TONES: Record<ScheduleAlertStatus, string> = {
  ON_TRACK: '',
  DUE_SOON: 'bg-chart-4/5 ring-chart-4/50',
  OVERDUE: 'bg-destructive/5 ring-1 ring-destructive/50'
}

const DAY_MS = 24 * 60 * 60 * 1000

function ProgressRow({
  icon: Icon,
  label,
  detail,
  percent,
  status
}: {
  icon: typeof Gauge
  label: string
  detail: string
  percent: number
  status: ScheduleAlertStatus
}) {
  const clamped = Math.min(100, Math.max(0, percent))

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5">
          <Icon className="size-3.5 text-muted-foreground" />
          {label}
        </span>
        <span className="text-muted-foreground text-xs">{detail}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={cn(
            'h-full rounded-full transition-all',
            BAR_COLORS[status]
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}

function timeProgress(schedule: Schedule) {
  if (
    !schedule.intervalMonths ||
    !schedule.lastExecutedAt ||
    !schedule.nextDueDate ||
    schedule.daysRemaining === null
  ) {
    return null
  }

  const totalDays =
    (new Date(schedule.nextDueDate).getTime() -
      new Date(schedule.lastExecutedAt).getTime()) /
    DAY_MS
  const elapsedDays = totalDays - schedule.daysRemaining
  const percent = totalDays > 0 ? (elapsedDays / totalDays) * 100 : 100
  const elapsedMonths = Math.max(
    0,
    Math.floor((elapsedDays / totalDays) * schedule.intervalMonths)
  )

  return {
    percent,
    label: `${elapsedMonths.toLocaleString('pt-BR')} de ${schedule.intervalMonths} meses`,
    detail: `Vence em ${formatDate(schedule.nextDueDate)}`,
    status: (schedule.daysRemaining < 0
      ? 'OVERDUE'
      : schedule.daysRemaining <= schedule.alertDaysBefore
        ? 'DUE_SOON'
        : 'ON_TRACK') as ScheduleAlertStatus
  }
}

function kmProgress(schedule: Schedule) {
  if (
    !schedule.intervalKm ||
    schedule.kmRemaining === null ||
    schedule.nextDueOdometerKm === null
  ) {
    return null
  }

  const driven = schedule.intervalKm - schedule.kmRemaining

  return {
    percent: (driven / schedule.intervalKm) * 100,
    label: `${Math.max(0, driven).toLocaleString('pt-BR')} de ${schedule.intervalKm.toLocaleString('pt-BR')} km`,
    detail: `Vence aos ${schedule.nextDueOdometerKm.toLocaleString('pt-BR')} km`,
    status: (schedule.kmRemaining <= 0
      ? 'OVERDUE'
      : schedule.kmRemaining <= schedule.alertKmBefore
        ? 'DUE_SOON'
        : 'ON_TRACK') as ScheduleAlertStatus
  }
}

/** Uma barra só: a do critério mais adiantado; o outro vira texto na linha de baixo */
export function pickProgress(schedule: Schedule) {
  const time = timeProgress(schedule)
  const km = kmProgress(schedule)

  if (time && km) {
    return time.percent >= km.percent
      ? { main: { ...time, icon: CalendarClock }, secondary: km }
      : { main: { ...km, icon: Gauge }, secondary: time }
  }

  if (time) return { main: { ...time, icon: CalendarClock }, secondary: null }
  if (km) return { main: { ...km, icon: Gauge }, secondary: null }

  return { main: null, secondary: null }
}

interface ScheduleCardProps {
  schedule: Schedule
  onRegister: () => void
  onEdit: () => void
  onToggleActive: () => void
  onDelete: () => void
}

export function ScheduleCard({
  schedule,
  onRegister,
  onEdit,
  onToggleActive,
  onDelete
}: ScheduleCardProps) {
  const { main, secondary } = pickProgress(schedule)
  const forecast = schedule.isActive ? describeForecast(schedule) : null
  const snoozedUntil = schedule.isActive ? activeSnooze(schedule) : null

  return (
    <Card
      data-slot="schedule-card"
      className={cn(
        schedule.isActive ? CARD_TONES[schedule.alertStatus] : 'opacity-60'
      )}
    >
      <CardHeader>
        <CardTitle className="leading-snug">{schedule.title}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <ScheduleStatusBadge status={schedule.alertStatus} />
          <span>
            {schedule.isActive
              ? describeDue(schedule)
              : 'Pausado (não gera alertas)'}
          </span>
        </CardDescription>
        <CardAction>
          <ScheduleActionsMenu
            schedule={schedule}
            onEdit={onEdit}
            onToggleActive={onToggleActive}
            onDelete={onDelete}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {main && <ProgressRow {...main} />}
        {forecast && <p className="text-xs">{forecast}</p>}
        {snoozedUntil && (
          <p className="text-muted-foreground text-xs">
            Lembrete adiado até {formatDate(snoozedUntil)}
          </p>
        )}
        <p className="text-muted-foreground text-xs leading-relaxed">
          A cada {describeInterval(schedule)}
          {schedule.lastExecutedAt &&
            ` · última: ${formatDate(schedule.lastExecutedAt)}`}
          {schedule.lastExecutedOdometerKm !== null &&
            ` aos ${schedule.lastExecutedOdometerKm.toLocaleString('pt-BR')} km`}
          {secondary &&
            ` · ${secondary.label}, ${secondary.detail.toLowerCase()}`}
        </p>
        {schedule.description && (
          <p className="whitespace-pre-line break-words rounded-md bg-muted/40 px-2.5 py-2 text-muted-foreground text-xs">
            {schedule.description}
          </p>
        )}
      </CardContent>
      <CardFooter className="mt-auto">
        <Button
          variant={schedule.alertStatus === 'ON_TRACK' ? 'outline' : 'default'}
          size="lg"
          className="w-full"
          onClick={onRegister}
        >
          <Wrench /> Registrar execução
        </Button>
      </CardFooter>
    </Card>
  )
}
