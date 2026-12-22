import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'

import { APP_TIME_ZONE, todayInTimeZone } from '@/core/utils/utc-date'

import { ExpenseAlertService } from '../application/services/expense-alert.service'

/** Todo dia às 08:00 (São Paulo): contas a pagar perto do vencimento ou vencidas */
@Injectable()
export class NotifyDueExpensesCron {
  private readonly logger = new Logger(NotifyDueExpensesCron.name)

  constructor(private expenseAlertService: ExpenseAlertService) {}

  @Cron('0 8 * * *', { name: 'notify-due-expenses', timeZone: APP_TIME_ZONE })
  async run(): Promise<void> {
    try {
      const summary = await this.expenseAlertService.run(todayInTimeZone())

      this.logger.log(
        `Unpaid expenses evaluated: ${summary.evaluated}, notified: ${summary.notified}`
      )
    } catch (error) {
      this.logger.error(
        'Failed to notify due expenses',
        error instanceof Error ? error.stack : error
      )
    }
  }
}
