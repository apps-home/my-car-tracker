import { Module } from '@nestjs/common'

import { UserModule } from '../user/user.module'
import { VehicleModule } from '../vehicles/vehicle.module'
import { NotifyDueExpensesCron } from './adapters/notify-due-expenses.cron'
import { ExpenseAlertService } from './application/services/expense-alert.service'
import { CreateExpenseUseCase } from './application/use-cases/create-expense'
import { DeleteExpenseUseCase } from './application/use-cases/delete-expense'
import { FindExpenseByIdUseCase } from './application/use-cases/find-expense'
import { ListExpenseSuggestionsUseCase } from './application/use-cases/list-expense-suggestions'
import { ListExpensesUseCase } from './application/use-cases/list-expenses'
import { UpdateExpenseUseCase } from './application/use-cases/update-expense'
import { ExpenseRepository } from './domain/expense.repository'
import { ExpenseController } from './infra/expense.controller'
import { PrismaExpenseRepository } from './infra/repositories/prisma.expense.repository'

@Module({
  imports: [UserModule, VehicleModule],
  controllers: [ExpenseController],
  providers: [
    { provide: ExpenseRepository, useClass: PrismaExpenseRepository },
    CreateExpenseUseCase,
    ListExpensesUseCase,
    ListExpenseSuggestionsUseCase,
    FindExpenseByIdUseCase,
    UpdateExpenseUseCase,
    DeleteExpenseUseCase,
    ExpenseAlertService,
    NotifyDueExpensesCron
  ],
  exports: [ExpenseRepository]
})
export class ExpenseModule {}
