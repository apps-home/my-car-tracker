'use client'

import { Button, buttonVariants } from '@lib/ui/components/button'
import { Card, CardContent } from '@lib/ui/components/card'
import { FilterSelect } from '@lib/ui/components/FilterSelect'
import { Label } from '@lib/ui/components/label'
import { Skeleton } from '@lib/ui/components/skeleton'
import { cn } from '@lib/ui/lib/utils'
import { FileText, Import, ScanText } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'

import type { NotesImportPreview as Preview } from '@/features/imports/api/types'
import { NotesImportPreview } from '@/features/imports/components/NotesImportPreview'
import {
  useImportNotes,
  usePreviewNotesImport
} from '@/features/imports/hooks/use-notes-import'
import {
  countSelected,
  hasErrors,
  type ImportDrafts,
  toDrafts,
  toImportDTO
} from '@/features/imports/utils/drafts'
import { useActiveVehicle } from '@/features/vehicles/hooks/use-active-vehicle'
import { EmptyState } from '@/shared/components/EmptyState'
import { NoVehicleState } from '@/shared/components/NoVehicleState'
import { PageHeader } from '@/shared/components/PageHeader'
import { yearOptions } from '@/shared/utils/year-options'

const EXAMPLE = `NOVEMBRO:
* 605 GASOLINA ( 1, 8, 15, 19, 25, 26 )
* 100 pai

14/07/2026 — 114.000KM
* ÓLEO 5w30
* 2 PNEUS (DIANTEIRO)`

const YEAR_OPTIONS = yearOptions(10, 0).slice(1)

export default function ImportClient() {
  const { vehicle, isLoading: isLoadingVehicle } = useActiveVehicle()

  const [text, setText] = useState('')
  const [defaultYear, setDefaultYear] = useState(
    String(new Date().getFullYear())
  )
  const [preview, setPreview] = useState<Preview | null>(null)
  const [drafts, setDrafts] = useState<ImportDrafts | null>(null)
  const [imported, setImported] = useState(false)

  const { mutateAsync: readNote, isPending: isReading } =
    usePreviewNotesImport()
  const { mutateAsync: importNotes, isPending: isImporting } = useImportNotes()

  if (isLoadingVehicle) {
    return (
      <main className="container mx-auto flex flex-col gap-4 p-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64" />
      </main>
    )
  }

  if (!vehicle) {
    return (
      <main className="container mx-auto flex flex-col gap-4 p-4">
        <PageHeader title="Importar do Notes" />
        <NoVehicleState />
      </main>
    )
  }

  async function handleRead() {
    if (!vehicle || !text.trim()) return

    try {
      const result = await readNote({
        vehicleId: vehicle.id,
        text,
        defaultYear: Number(defaultYear)
      })

      setPreview(result)
      setDrafts(toDrafts(result))
      setImported(false)
    } catch {
      // o erro já é exibido pelo toast do hook
    }
  }

  async function handleImport() {
    if (!vehicle || !drafts) return

    try {
      await importNotes(toImportDTO(vehicle.id, drafts))
      setImported(true)
      setPreview(null)
      setDrafts(null)
      setText('')
    } catch {
      // o erro já é exibido pelo toast do hook
    }
  }

  const selected = drafts ? countSelected(drafts) : null
  const nothingRecognized =
    preview && !preview.months.length && !preview.maintenances.length
  const canImport =
    !!drafts &&
    !!selected &&
    selected.fuelLogs + selected.maintenances > 0 &&
    !hasErrors(drafts)

  return (
    <main className="container mx-auto flex flex-col gap-4 p-4 pb-24">
      <PageHeader
        title="Importar do Notes"
        description={`${vehicle.name} · cole as anotações, confira a prévia e importe`}
      />

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="notes-text" className="text-xs">
              Anotações
            </Label>
            <textarea
              id="notes-text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={EXAMPLE}
              rows={10}
              className="w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 py-2 font-mono text-xs outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
            />
            <p className="text-[11px] text-muted-foreground">
              Meses (<code>NOVEMBRO:</code>) com o combustível e os dias, ajudas
              (<code>100 pai</code>) e manutenções (
              <code>14/07/2026 — 114.000KM</code> e os itens abaixo). Pode colar
              tudo junto.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <Label className="text-xs">Ano dos meses sem ano</Label>
              <FilterSelect
                value={defaultYear}
                onChange={setDefaultYear}
                options={YEAR_OPTIONS}
              />
            </div>
            <Button
              onClick={handleRead}
              disabled={!text.trim() || isReading}
              className="sm:ml-auto"
            >
              <ScanText /> {isReading ? 'Lendo…' : 'Ler nota'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {imported && (
        <EmptyState
          icon={Import}
          title="Importação concluída"
          description="Os abastecimentos entraram sem km e as manutenções com valor zero: edite quando quiser completar."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                href="/fuel-logs?year=all"
                className={cn(buttonVariants({ variant: 'outline' }))}
              >
                Ver abastecimentos
              </Link>
              <Link
                href="/maintenances"
                className={cn(buttonVariants({ variant: 'outline' }))}
              >
                Ver manutenções
              </Link>
            </div>
          }
        />
      )}

      {nothingRecognized && (
        <EmptyState
          icon={FileText}
          title="Nada reconhecido na nota"
          description="Confira o formato no exemplo do campo acima. As linhas ignoradas aparecem abaixo com o motivo."
        />
      )}

      {preview && drafts && (
        <>
          <NotesImportPreview
            drafts={drafts}
            ignored={preview.ignored}
            onChange={setDrafts}
          />

          {selected && !nothingRecognized && (
            <div className="sticky bottom-20 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 shadow-md sm:bottom-4">
              <span className="text-xs">
                {selected.fuelLogs} abastecimentos e {selected.maintenances}{' '}
                manutenções marcados
              </span>
              <Button
                onClick={handleImport}
                disabled={!canImport || isImporting}
              >
                <Import /> {isImporting ? 'Importando…' : 'Importar'}
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  )
}
