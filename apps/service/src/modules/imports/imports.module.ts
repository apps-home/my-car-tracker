import { Module } from '@nestjs/common'

import { FuelLogModule } from '../fuel-logs/fuel-log.module'
import { MaintenanceModule } from '../maintenances/maintenance.module'
import { VehicleModule } from '../vehicles/vehicle.module'
import { ImportNotesUseCase } from './application/use-cases/import-notes'
import { PreviewNotesImportUseCase } from './application/use-cases/preview-notes-import'
import { ImportsController } from './infra/imports.controller'

/** Importação do histórico do Notes do iPhone (abastecimentos e manutenções) */
@Module({
  imports: [VehicleModule, FuelLogModule, MaintenanceModule],
  controllers: [ImportsController],
  providers: [PreviewNotesImportUseCase, ImportNotesUseCase]
})
export class ImportsModule {}
