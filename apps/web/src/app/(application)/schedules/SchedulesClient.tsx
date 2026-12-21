'use client'

import { Button } from '@lib/ui/components/button'
import { ConfirmDeleteDialog } from '@lib/ui/components/ConfirmDeleteDialog'
import { Skeleton } from '@lib/ui/components/skeleton'
import { cn } from '@lib/ui/lib/utils'
import { CalendarCheck, ChevronDown, ListChecks, Plus } from 'lucide-react'
import { parseAsBoolean, parseAsString, useQueryState } from 'nuqs'
import { useState } from 'react'

import { MaintenanceFormDialog } from '@/features/maintenances/components/MaintenanceFormDialog'
import type {
  Schedule,
  ScheduleAlertStatus
} from '@/features/schedules/api/types'
import { ScheduleCard } from '@/features/schedules/components/ScheduleCard'
import { ScheduleFormDialog } from '@/features/schedules/components/ScheduleFormDialog'
import { ScheduleRow } from '@/features/schedules/components/ScheduleRow'
import { SeedSchedulesDialog } from '@/features/schedules/components/SeedSchedulesDialog'
import {
  useDeleteSchedule,
  useSchedules,
  useUpdateSchedule
} from '@/features/schedules/hooks/use-schedules'
import { sortByUrgency } from '@/features/schedules/utils/schedule-labels'
import { useActiveVehicle } from '@/features/vehicles/hooks/use-active-vehicle'
import { EmptyState } from '@/shared/components/EmptyState'
import { NoVehicleState } from '@/shared/components/NoVehicleState'
import { PageHeader } from '@/shared/components/PageHeader'
import { useMediaQuery } from '@/shared/hooks/use-media-query'

const ALL = 'all'

type StatusFilter = typeof ALL | ScheduleAlertStatus

const FILTERS: {
  value: StatusFilter
  label: string
  dot: string | null
}[] = [
  { value: ALL, label: 'Todos', dot: null },
  { value: 'OVERDUE', label: 'Vencidos', dot: 'bg-destructive' },
  { value: 'DUE_SOON', label: 'Perto de vencer', dot: 'bg-chart-4' },
  { value: 'ON_TRACK', label: 'Em dia', dot: 'bg-primary' }
]

export default function SchedulesClient() {
  const { vehicle, isLoading: isLoadingVehicle } = useActiveVehicle()

  const [status, setStatus] = useQueryState(
    'status',
    parseAsString.withDefault(ALL)
  )
  const [isCreating, setIsCreating] = useQueryState(
    'new',
    parseAsBoolean.withDefault(false)
  )
  const [isSeeding, setIsSeeding] = useState(false)
  const [editing, setEditing] = useState<Schedule | null>(null)
  const [deleting, setDeleting] = useState<Schedule | null>(null)
  const [registering, setRegistering] = useState<Schedule | null>(null)

  const { data: schedules = [], isLoading } = useSchedules(
    {
      vehicleId: vehicle?.id,
      includeInactive: true
    },
    !!vehicle
  )
  const { mutateAsync: updateSchedule } = useUpdateSchedule()

  const isMobile = useMediaQuery('(max-width: 767px)')
  const [okOpen, setOkOpen] = useState<boolean | null>(null)
  // No celular os planos em dia começam recolhidos; o que vence fica sempre à vista
  const isOkOpen = okOpen ?? !isMobile

  const activeSchedules = sortByUrgency(
    schedules.filter((schedule) => schedule.isActive)
  )
  const pausedSchedules = schedules.filter((schedule) => !schedule.isActive)
  const overdue = activeSchedules.filter(
    (item) => item.alertStatus === 'OVERDUE'
  )
  const dueSoon = activeSchedules.filter(
    (item) => item.alertStatus === 'DUE_SOON'
  )
  const onTrack = activeSchedules.filter(
    (item) => item.alertStatus === 'ON_TRACK'
  )

  const counts: Record<StatusFilter, number> = {
    [ALL]: schedules.length,
    OVERDUE: overdue.length,
    DUE_SOON: dueSoon.length,
    ON_TRACK: onTrack.length
  }
  const show = (value: ScheduleAlertStatus) =>
    status === ALL || status === value

  function actionsFor(schedule: Schedule) {
    return {
      schedule,
      onRegister: () => setRegistering(schedule),
      onEdit: () => setEditing(schedule),
      onToggleActive: () =>
        updateSchedule({
          id: schedule.id,
          dto: { isActive: !schedule.isActive }
        }).catch(() => undefined),
      onDelete: () => setDeleting(schedule)
    }
  }

  function renderCards(items: Schedule[]) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((schedule) => (
          <ScheduleCard key={schedule.id} {...actionsFor(schedule)} />
        ))}
      </div>
    )
  }

  function renderRows(items: Schedule[]) {
    return (
      <ul className="divide-y overflow-hidden rounded-xl border bg-card">
        {items.map((schedule) => (
          <ScheduleRow key={schedule.id} {...actionsFor(schedule)} />
        ))}
      </ul>
    )
  }
  const { mutateAsync: deleteSchedule, isPending: isDeleting } =
    useDeleteSchedule()

  if (isLoadingVehicle) {
    return (
      <main className="container mx-auto flex flex-col gap-4 p-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-40" />
      </main>
    )
  }

  if (!vehicle) {
    return (
      <main className="container mx-auto flex flex-col gap-4 p-4">
        <PageHeader title="Planos preventivos" />
        <NoVehicleState />
      </main>
    )
  }

  return (
    <main className="container mx-auto flex flex-col gap-4 p-4 pb-24">
      <PageHeader
        title="Planos preventivos"
        description={`${vehicle.name} · avisamos pelo que vencer primeiro: tempo ou km`}
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setIsSeeding(true)}>
              <ListChecks /> Sugeridos
            </Button>
            <Button onClick={() => setIsCreating(true)}>
              <Plus /> Novo plano
            </Button>
          </div>
        }
      />

      <nav
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1"
        aria-label="Filtrar por status"
      >
        {FILTERS.map((filter) => {
          const active = status === filter.value

          return (
            <button
              key={filter.value}
              type="button"
              aria-pressed={active}
              onClick={() => setStatus(filter.value)}
              className={cn(
                'flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border pr-2 pl-4 font-medium text-sm transition-colors md:h-9',
                active
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-foreground hover:bg-muted'
              )}
            >
              {filter.dot && (
                <span
                  aria-hidden="true"
                  className={cn('size-2 rounded-full', filter.dot)}
                />
              )}
              {filter.label}
              <span
                className={cn(
                  'min-w-6 rounded-full px-1.5 py-0.5 text-center font-semibold text-xs tabular-nums',
                  active
                    ? 'bg-background/20 text-background'
                    : 'bg-muted text-muted-foreground'
                )}
              >
                {counts[filter.value]}
              </span>
            </button>
          )
        })}
      </nav>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
      ) : schedules.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={
            status === ALL
              ? 'Nenhum plano preventivo'
              : 'Nenhum plano com esse status'
          }
          description="Comece pelos sugeridos (óleo, filtros, pneus, fluidos e palhetas) e ajuste os intervalos ao manual do seu carro."
          action={
            status === ALL && (
              <Button onClick={() => setIsSeeding(true)}>
                <ListChecks /> Ativar planos sugeridos
              </Button>
            )
          }
        />
      ) : (
        <>
          {show('OVERDUE') && overdue.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-semibold text-destructive text-xs uppercase tracking-wider">
                Vencidos · {overdue.length}
              </h2>
              {renderCards(overdue)}
            </section>
          )}

          {show('DUE_SOON') && dueSoon.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-semibold text-chart-4 text-xs uppercase tracking-wider">
                Perto de vencer · {dueSoon.length}
              </h2>
              {renderCards(dueSoon)}
            </section>
          )}

          {show('ON_TRACK') && onTrack.length > 0 && (
            <section className="flex flex-col gap-3">
              <button
                type="button"
                onClick={() => setOkOpen(!isOkOpen)}
                aria-expanded={isOkOpen}
                className="flex min-h-11 items-center justify-between gap-2 text-left font-semibold text-primary text-xs uppercase tracking-wider md:min-h-0"
              >
                Em dia · {onTrack.length}
                <ChevronDown
                  className={cn(
                    'size-4 transition-transform',
                    isOkOpen && 'rotate-180'
                  )}
                />
              </button>
              {isOkOpen && renderRows(onTrack)}
            </section>
          )}

          {status === ALL && pausedSchedules.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="font-semibold text-muted-foreground text-xs uppercase tracking-wider">
                Pausados · {pausedSchedules.length} · não geram alertas
              </h2>
              {renderRows(pausedSchedules)}
            </section>
          )}
        </>
      )}

      <ScheduleFormDialog
        open={isCreating || !!editing}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreating(null)
            setEditing(null)
          }
        }}
        vehicle={vehicle}
        schedule={editing}
      />

      <SeedSchedulesDialog
        open={isSeeding}
        onOpenChange={setIsSeeding}
        vehicle={vehicle}
        existingTitles={schedules.map(({ title }) => title)}
      />

      <MaintenanceFormDialog
        open={!!registering}
        onOpenChange={(open) => !open && setRegistering(null)}
        vehicle={vehicle}
        presetSchedule={registering}
      />

      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Excluir plano"
        itemName={deleting?.title ?? ''}
        trailing="? As manutenções já registradas continuam no histórico. Para só parar os alertas, pause o plano."
        confirmLabel="Excluir"
        isPending={isDeleting}
        onConfirm={async () => {
          if (!deleting) return
          await deleteSchedule(deleting.id)
          setDeleting(null)
        }}
      />
    </main>
  )
}
