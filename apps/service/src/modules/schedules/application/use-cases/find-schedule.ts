import { Injectable } from '@nestjs/common'

import { Either, left, right } from '@/core/utils/Either'
import { addDaysUtc, todayInTimeZone } from '@/core/utils/utc-date'
import { VehicleRepository } from '@/modules/vehicles/domain/vehicle.repository'

import { ScheduleHTTP, ScheduleMapper } from '../../domain/schedule.mapper'
import { ScheduleRepository } from '../../domain/schedule.repository'
import { evaluateSchedule } from '../../domain/schedule-calculator'
import {
  calculateDrivingPace,
  FORECAST_WINDOW_DAYS,
  forecastSchedule
} from '../../domain/schedule-forecast'
import { ScheduleNotFoundError } from '../errors/schedule-not-found.error'

type Response = Either<ScheduleNotFoundError, ScheduleHTTP>

@Injectable()
export class FindScheduleByIdUseCase {
  constructor(
    private scheduleRepository: ScheduleRepository,
    private vehicleRepository: VehicleRepository
  ) {}

  async execute(userId: string, id: string): Promise<Response> {
    const schedule = await this.scheduleRepository.findById(id, userId)

    if (!schedule) {
      return left(new ScheduleNotFoundError())
    }

    const today = todayInTimeZone()
    const [vehicle, readings] = await Promise.all([
      this.vehicleRepository.findById(schedule.vehicleId, userId),
      this.vehicleRepository.listOdometerReadings(
        userId,
        addDaysUtc(today, -FORECAST_WINDOW_DAYS)
      )
    ])
    const currentKm = vehicle?.currentOdometerKm ?? 0
    const pace = calculateDrivingPace(
      readings.filter(({ vehicleId }) => vehicleId === schedule.vehicleId),
      today
    )

    return right(
      ScheduleMapper.toHTTP(
        schedule,
        evaluateSchedule(schedule, currentKm, today),
        forecastSchedule(schedule, pace, currentKm, today)
      )
    )
  }
}
