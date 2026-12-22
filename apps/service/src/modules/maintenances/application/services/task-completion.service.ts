import { Injectable } from '@nestjs/common'

import type { MaintenanceTask } from '../../domain/maintenance-task.entity'
import { MaintenanceTaskRepository } from '../../domain/maintenance-task.repository'
import { MaintenanceTaskNotFoundError } from '../errors/maintenance-task-not-found.error'

/** Dá baixa nas tarefas de oficina resolvidas em uma manutenção */
@Injectable()
export class TaskCompletionService {
  constructor(private taskRepository: MaintenanceTaskRepository) {}

  /** Busca as tarefas antes de gravar; todas precisam ser do mesmo veículo */
  async find(
    userId: string,
    vehicleId: string,
    ids: string[] = []
  ): Promise<MaintenanceTask[] | MaintenanceTaskNotFoundError> {
    const tasks: MaintenanceTask[] = []

    for (const id of new Set(ids)) {
      const task = await this.taskRepository.findById(id, userId)

      if (!task || task.vehicleId !== vehicleId) {
        return new MaintenanceTaskNotFoundError()
      }

      tasks.push(task)
    }

    return tasks
  }

  async complete(tasks: MaintenanceTask[], date: Date): Promise<void> {
    for (const task of tasks) {
      if (task.completeOn(date)) {
        await this.taskRepository.save(task)
      }
    }
  }
}
