import { Injectable, Logger } from '@nestjs/common'

import { DomainNotifier } from '@/core/domain/notifications/domain-notifier.interface'
import { NOTIFICATION_WORKFLOWS } from '@/core/domain/notifications/notification.constants'
import {
  DomainWebhook,
  WEBHOOKS
} from '@/core/domain/webhooks/domain-webhook.interface'
import { addDaysUtc, differenceInCalendarDaysUtc } from '@/core/utils/utc-date'
import { UserRepository } from '@/modules/user/domain/user.repository'
import type { Vehicle } from '@/modules/vehicles/domain/vehicle.entity'
import { VehicleRepository } from '@/modules/vehicles/domain/vehicle.repository'

import { EXPENSE_ALERT_DAYS, type Expense } from '../../domain/expense.entity'
import { ExpenseRepository } from '../../domain/expense.repository'

export interface ExpenseDuePayload extends Record<string, unknown> {
  expenseId: string
  vehicleId: string
  vehicleName: string
  title: string
  status: 'DUE_SOON' | 'OVERDUE'
  message: string
  amount: number
  daysRemaining: number
  /** YYYY-MM-DD */
  dueDate: string
}

function describeDueDate(days: number) {
  if (days === 0) return 'vence hoje'

  const count = Math.abs(days)
  const text = `${count} ${count === 1 ? 'dia' : 'dias'}`

  return days > 0 ? `vence em ${text}` : `venceu há ${text}`
}

/**
 * Avisa (Novu in-app + webhook do n8n) das contas a pagar: dias antes, no
 * vencimento e toda semana depois dele. Sem entrega em nenhum canal, o aviso é
 * tentado de novo na próxima execução.
 */
@Injectable()
export class ExpenseAlertService {
  private readonly logger = new Logger(ExpenseAlertService.name)

  constructor(
    private expenseRepository: ExpenseRepository,
    private vehicleRepository: VehicleRepository,
    private userRepository: UserRepository,
    private notifier: DomainNotifier,
    private webhook: DomainWebhook
  ) {}

  async run(today: Date): Promise<{ evaluated: number; notified: number }> {
    const expenses = await this.expenseRepository.findUnpaidDueUntilForSystem(
      addDaysUtc(today, EXPENSE_ALERT_DAYS)
    )
    const vehicles = await this.vehicleRepository.findManyByIdsForSystem([
      ...new Set(expenses.map(({ vehicleId }) => vehicleId))
    ])
    const vehiclesById = new Map(
      vehicles.map((vehicle) => [vehicle.id, vehicle])
    )
    let notified = 0

    for (const expense of expenses) {
      const vehicle = vehiclesById.get(expense.vehicleId)

      // Veículo vendido não gera alerta
      if (!vehicle?.isActive || !expense.hasPendingAlert(today)) continue

      if (await this.notify(expense, vehicle, today)) {
        expense.markNotified()
        await this.expenseRepository.save(expense)
        notified++
      }
    }

    return { evaluated: expenses.length, notified }
  }

  private async notify(
    expense: Expense,
    vehicle: Vehicle,
    today: Date
  ): Promise<boolean> {
    const daysRemaining = differenceInCalendarDaysUtc(expense.date, today)
    const dueDate = expense.date.toISOString().slice(0, 10)
    const amount = expense.amount.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    })
    const payload: ExpenseDuePayload = {
      expenseId: expense.id,
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      title: expense.description,
      status: daysRemaining < 0 ? 'OVERDUE' : 'DUE_SOON',
      message: `${expense.description} (${vehicle.name}), ${amount}: ${describeDueDate(daysRemaining)}`,
      amount: expense.amount,
      daysRemaining,
      dueDate
    }

    try {
      const user = await this.userRepository.findById(expense.userId)

      const [inApp, webhook] = await Promise.all([
        this.notifier.send({
          workflow: NOTIFICATION_WORKFLOWS.EXPENSE_DUE,
          to: {
            subscriberId: expense.userId,
            email: user?.email,
            name: user?.name
          },
          payload,
          // O dia distingue os lembretes da mesma conta
          transactionId: [
            'expense-due',
            expense.id,
            dueDate,
            today.toISOString().slice(0, 10)
          ].join(':')
        }),
        this.webhook.trigger(WEBHOOKS.EXPENSE_DUE, {
          ...payload,
          user: user
            ? { id: user.id, name: user.name, email: user.email }
            : null
        })
      ])

      return inApp === 'sent' || webhook
    } catch (error) {
      this.logger.error(
        `Failed to notify expense ${expense.id}`,
        error instanceof Error ? error.stack : error
      )
      return false
    }
  }
}
