import { apiClient } from '@/infrastructure/services/api-client'

import type {
  ImportNotesDTO,
  ImportNotesResponse,
  NotesImportPreview,
  PreviewNotesImportDTO
} from './types'

const BASE_URL = '/imports/notes'

export async function previewNotesImport(
  dto: PreviewNotesImportDTO
): Promise<NotesImportPreview> {
  const response = await apiClient.post<NotesImportPreview>(
    `${BASE_URL}/preview`,
    dto
  )
  return response.data
}

export async function importNotes(
  dto: ImportNotesDTO
): Promise<ImportNotesResponse> {
  const response = await apiClient.post<ImportNotesResponse>(BASE_URL, dto)
  return response.data
}
