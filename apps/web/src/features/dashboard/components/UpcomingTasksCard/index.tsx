import { Badge } from '@lib/ui/components/badge'
import { buttonVariants } from '@lib/ui/components/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@lib/ui/components/card'
import { cn } from '@lib/ui/lib/utils'
import {
  CalendarClock,
  ClipboardList,
  type LucideIcon,
  Repeat,
  Wrench
} from 'lucide-react'
import Link from 'next/link'

import type { MaintenanceTask } from '@/features/maintenances/api/types'
import { formatDate } from '@/shared/utils/format-date'

interface UpcomingTasksCardProps {
  tasks: MaintenanceTask[]
  limit?: number
}

interface DatedTask {
  task: MaintenanceTask
  /** Data usada na ordenação e para saber se já passou */
  date: Date
  label: string
}

/** Pendências com data: periódicas (próximo vencimento) e as com mês/ano alvo */
function toDatedTask(task: MaintenanceTask): DatedTask | null {
  if (task.isCompleted) return null

  if (task.priority === 'RECURRING') {
    if (!task.nextDueDate) return null

    return {
      task,
      date: new Date(task.nextDueDate),
      label: formatDate(task.nextDueDate)
    }
  }

  if (!task.targetYear) return null

  // Sem mês, vale o fim do ano; com mês, o fim desse mês
  const month = task.targetMonth ?? 12

  return {
    task,
    date: new Date(Date.UTC(task.targetYear, month, 0, 23, 59, 59)),
    label: task.targetMonth
      ? `${String(task.targetMonth).padStart(2, '0')}/${task.targetYear}`
      : String(task.targetYear)
  }
}

const GROUPS: {
  priority: MaintenanceTask['priority']
  title: string
  hint: string
  icon: LucideIcon
  headerClassName: string
  iconClassName: string
}[] = [
  {
    priority: 'RECURRING',
    title: 'Periódicas',
    hint: 'repetem a cada intervalo',
    icon: Repeat,
    headerClassName: 'bg-chart-2/10',
    iconClassName: 'text-chart-2'
  },
  {
    priority: 'NEXT_VISIT',
    title: 'Próxima manutenção',
    hint: 'para a próxima ida à oficina',
    icon: Wrench,
    headerClassName: 'bg-chart-4/10',
    iconClassName: 'text-chart-4'
  },
  {
    priority: 'FUTURE',
    title: 'Futuras',
    hint: 'longo prazo',
    icon: CalendarClock,
    headerClassName: 'bg-chart-3/10',
    iconClassName: 'text-chart-3'
  }
]

function formatInterval(days: number | null) {
  if (!days) return null
  if (days % 30 === 0) {
    const months = days / 30
    return months === 1 ? 'todo mês' : `a cada ${months} meses`
  }
  return days === 1 ? 'todo dia' : `a cada ${days} dias`
}

/** Lembrete das tarefas da oficina que têm data e ainda não foram concluídas, por tipo */
export function UpcomingTasksCard({
  tasks,
  limit = 5
}: UpcomingTasksCardProps) {
  const now = Date.now()

  const dated = tasks
    .map(toDatedTask)
    .filter((item): item is DatedTask => item !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime())

  const groups = GROUPS.map((group) => ({
    ...group,
    items: dated.filter((item) => item.task.priority === group.priority)
  })).filter((group) => group.items.length > 0)

  return (
    <Card data-slot="upcoming-tasks-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="size-4 text-primary" />
          Para fazer na oficina
        </CardTitle>
        <CardDescription>
          {dated.length === 0
            ? 'Nenhuma tarefa com data'
            : `${dated.length} com data, separadas por tipo`}
        </CardDescription>
        <CardAction>
          <Link
            href="/maintenances"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Ver tarefas
          </Link>
        </CardAction>
      </CardHeader>
      {groups.length > 0 && (
        <CardContent className="flex flex-col gap-4">
          {groups.map((group) => (
            <section
              key={group.priority}
              className="overflow-hidden rounded-lg ring-1 ring-foreground/15"
            >
              <h3
                className={cn(
                  'flex items-center gap-2 px-3 py-2.5',
                  group.headerClassName
                )}
              >
                <group.icon
                  className={cn('size-4 shrink-0', group.iconClassName)}
                />
                <span className="font-semibold text-sm">{group.title}</span>
                <Badge variant="secondary">{group.items.length}</Badge>
                <span className="ml-auto text-right text-muted-foreground text-xs">
                  {group.hint}
                </span>
              </h3>
              <ul className="divide-y divide-foreground/10 px-3 text-xs">
                {group.items.slice(0, limit).map(({ task, date, label }) => (
                  <li key={task.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-medium">{task.title}</p>
                      {(task.priority === 'RECURRING'
                        ? formatInterval(task.intervalDays)
                        : task.notes) && (
                        <p className="break-words text-muted-foreground text-xs">
                          {task.priority === 'RECURRING'
                            ? formatInterval(task.intervalDays)
                            : task.notes}
                        </p>
                      )}
                    </div>
                    <Badge
                      variant={date.getTime() < now ? 'destructive' : 'outline'}
                      className="shrink-0"
                    >
                      {label}
                    </Badge>
                  </li>
                ))}
              </ul>
              {group.items.length > limit && (
                <p className="border-foreground/10 border-t px-3 py-2 text-muted-foreground text-xs">
                  + {group.items.length - limit} em {group.title.toLowerCase()}
                </p>
              )}
            </section>
          ))}
        </CardContent>
      )}
    </Card>
  )
}
