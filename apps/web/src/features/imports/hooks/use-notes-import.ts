import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'

import { ANALYTICS_QUERY_KEY } from '@/features/dashboard/hooks/use-analytics'
import { FUEL_LOGS_QUERY_KEY } from '@/features/fuel-logs/hooks/use-fuel-logs'
import { MAINTENANCES_QUERY_KEY } from '@/features/maintenances/hooks/use-maintenances'
import { SCHEDULES_QUERY_KEY } from '@/features/schedules/hooks/use-schedules'
import { VEHICLES_QUERY_KEY } from '@/features/vehicles/hooks/use-vehicles'
import { queryClient } from '@/shared/providers/query-client'

import { importNotes, previewNotesImport } from '../api'
import type { ImportNotesDTO, PreviewNotesImportDTO } from '../api/types'

function errorMessage(error: any, fallback: string) {
  return error.response?.data?.message || error.message || fallback
}

/** Lê a nota no service, sem gravar nada */
export function usePreviewNotesImport() {
  return useMutation({
    mutationFn: (dto: PreviewNotesImportDTO) => previewNotesImport(dto),
    onError: (error: any) => {
      toast.error(errorMessage(error, 'Erro ao ler a nota'))
    }
  })
}

export function useImportNotes() {
  return useMutation({
    mutationFn: (dto: ImportNotesDTO) => importNotes(dto),
    onSuccess: ({ fuelLogs, maintenances }) => {
      for (const key of [
        FUEL_LOGS_QUERY_KEY,
        MAINTENANCES_QUERY_KEY,
        VEHICLES_QUERY_KEY,
        SCHEDULES_QUERY_KEY,
        ANALYTICS_QUERY_KEY
      ]) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }

      toast.success(
        `Importados ${fuelLogs} abastecimentos e ${maintenances} manutenções`
      )
    },
    onError: (error: any) => {
      toast.error(errorMessage(error, 'Erro ao importar'))
    }
  })
}
