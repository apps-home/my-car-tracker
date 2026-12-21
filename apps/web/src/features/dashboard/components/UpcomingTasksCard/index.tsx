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
import { ClipboardList } from 'lucide-react'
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
}[] = [
  {
    priority: 'RECURRING',
    title: 'Periódicas',
    hint: 'repetem a cada intervalo'
  },
  {
    priority: 'NEXT_VISIT',
    title: 'Próxima manutenção',
    hint: 'para a próxima ida à oficina'
  },
  { priority: 'FUTURE', title: 'Futuras', hint: 'longo prazo' }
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
        <CardContent className="flex flex-col gap-5">
          {groups.map((group) => (
            <section key={group.priority}>
              <h3 className="mb-1 flex items-baseline justify-between gap-2 border-b pb-1.5">
                <span className="font-semibold text-xs uppercase tracking-wider">
                  {group.title} · {group.items.length}
                </span>
                <span className="text-muted-foreground text-xs">
                  {group.hint}
                </span>
              </h3>
              <ul className="divide-y text-xs">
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
                <p className="mt-1 text-muted-foreground text-xs">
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
