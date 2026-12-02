import { CurrentUserId } from '@lib/auth/nest'
import { Body, Controller, HttpCode, Post } from '@nestjs/common'

import { toHttpException } from '@/infra/http/to-http-exception'

import { ImportNotesUseCase } from '../application/use-cases/import-notes'
import { PreviewNotesImportUseCase } from '../application/use-cases/preview-notes-import'
import { ImportNotesDTO, PreviewNotesImportDTO } from './imports.dto'

@Controller('imports')
export class ImportsController {
  constructor(
    private readonly previewNotesImportUseCase: PreviewNotesImportUseCase,
    private readonly importNotesUseCase: ImportNotesUseCase
  ) {}

  /** Lê a nota e devolve a prévia, sem gravar nada */
  @Post('notes/preview')
  @HttpCode(200)
  async previewNotes(
    @Body() data: PreviewNotesImportDTO,
    @CurrentUserId() userId: string
  ) {
    const result = await this.previewNotesImportUseCase.execute(userId, data)

    if (result.isLeft()) {
      throw toHttpException(result.value)
    }

    return result.value
  }

  @Post('notes')
  async importNotes(
    @Body() data: ImportNotesDTO,
    @CurrentUserId() userId: string
  ) {
    const result = await this.importNotesUseCase.execute(userId, data)

    if (result.isLeft()) {
      throw toHttpException(result.value)
    }

    return { message: 'Notes imported successfully', ...result.value }
  }
}
