'use client'

import { Badge } from '@lib/ui/components/badge'
import { Button, buttonVariants } from '@lib/ui/components/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@lib/ui/components/card'
import { Check, CircleDollarSign } from 'lucide-react'
import Link from 'next/link'

import type { Expense } from '@/features/expenses/api/types'
import { useUpdateExpense } from '@/features/expenses/hooks/use-expenses'
import { daysUntil, describeDueDate } from '@/features/expenses/utils/due-label'
import { formatCurrency } from '@/shared/utils/format-currency'
import { formatDate } from '@/shared/utils/format-date'

interface UpcomingBillsCardProps {
  /** Só despesas a pagar */
  expenses: Expense[]
  limit?: number
}

/** Contas a pagar (IPVA, seguro, licenciamento...), da que vence antes para a última */
export function UpcomingBillsCard({
  expenses,
  limit = 5
}: UpcomingBillsCardProps) {
  const { mutate: updateExpense, isPending } = useUpdateExpense()

  if (expenses.length === 0) return null

  const bills = [...expenses].sort((a, b) => a.date.localeCompare(b.date))
  const total = bills.reduce((sum, bill) => sum + bill.amount, 0)

  return (
    <Card data-slot="upcoming-bills-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CircleDollarSign className="size-4 text-primary" />
          Contas a pagar
        </CardTitle>
        <CardDescription>
          {bills.length} {bills.length === 1 ? 'conta' : 'contas'} ·{' '}
          {formatCurrency(total)}
        </CardDescription>
        <CardAction>
          <Link
            href="/expenses"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Ver despesas
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-xs">
          {bills.slice(0, limit).map((bill) => (
            <li key={bill.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="break-words font-medium">{bill.description}</p>
                <p className="text-muted-foreground text-xs">
                  {formatDate(bill.date)} · {formatCurrency(bill.amount)}
                </p>
              </div>
              <Badge
                variant={daysUntil(bill.date) < 0 ? 'destructive' : 'outline'}
                className="shrink-0"
              >
                {describeDueDate(bill.date)}
              </Badge>
              <Button
                variant="outline"
                size="sm"
                disabled={isPending}
                aria-label={`Marcar ${bill.description} como paga`}
                onClick={() =>
                  updateExpense({ id: bill.id, dto: { isPaid: true } })
                }
              >
                <Check /> Paguei
              </Button>
            </li>
          ))}
        </ul>
        {bills.length > limit && (
          <p className="mt-1 text-muted-foreground text-xs">
            + {bills.length - limit} a pagar
          </p>
        )}
      </CardContent>
    </Card>
  )
}
