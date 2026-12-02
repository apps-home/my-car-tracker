import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  IsArray,
  IsDate,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested
} from 'class-validator'

import {
  MAINTENANCE_TYPES,
  type MaintenanceType
} from '@/modules/maintenances/domain/maintenance-type'
import { FUEL_TYPES, type FuelType } from '@/modules/vehicles/domain/fuel-type'

export class PreviewNotesImportDTO {
  @IsUUID('4')
  vehicleId: string

  /** Texto colado do Notes */
  @IsString()
  @IsNotEmpty()
  @MaxLength(100_000)
  text: string

  @IsInt()
  @Min(2000)
  @Max(3000)
  defaultYear: number
}

export class ImportFuelEntryDTO {
  @IsIn(FUEL_TYPES)
  fuelType: FuelType

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  totalCost: number

  @IsArray()
  @ArrayMaxSize(31)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(31, { each: true })
  days: number[]
}

export class ImportHelpDTO {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount: number
}

export class ImportMonthDTO {
  @IsInt()
  @Min(2000)
  @Max(3000)
  year: number

  @IsInt()
  @Min(1)
  @Max(12)
  month: number

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ImportFuelEntryDTO)
  fuels: ImportFuelEntryDTO[]

  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ImportHelpDTO)
  helps: ImportHelpDTO[]
}

export class ImportMaintenanceItemDTO {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string

  @IsInt()
  @IsPositive()
  quantity: number
}

export class ImportMaintenanceDTO {
  /** Dia da manutenção (`YYYY-MM-DD`) */
  @Type(() => Date)
  @IsDate()
  date: Date

  @IsInt()
  @Min(0)
  odometerKm: number

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string

  @IsOptional()
  @IsIn(MAINTENANCE_TYPES)
  type?: MaintenanceType

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ImportMaintenanceItemDTO)
  items: ImportMaintenanceItemDTO[]
}

export class ImportNotesDTO {
  @IsUUID('4')
  vehicleId: string

  @IsArray()
  @ArrayMaxSize(240)
  @ValidateNested({ each: true })
  @Type(() => ImportMonthDTO)
  months: ImportMonthDTO[]

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ImportMaintenanceDTO)
  maintenances: ImportMaintenanceDTO[]
}
