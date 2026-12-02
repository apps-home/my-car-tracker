'use client'

import { Badge } from '@lib/ui/components/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@lib/ui/components/card'
import { Checkbox } from '@lib/ui/components/checkbox'
import { FilterSelect } from '@lib/ui/components/FilterSelect'
import { Input } from '@lib/ui/components/input'
import { cn } from '@lib/ui/lib/utils'
import { CircleAlert, Fuel, Wrench } from 'lucide-react'

import {
  MAINTENANCE_TYPES,
  type MaintenanceType
} from '@/features/maintenances/api/types'
import { MAINTENANCE_TYPE_LABELS } from '@/features/maintenances/utils/maintenance-labels'
import { FUEL_TYPES, type FuelType } from '@/features/vehicles/api/types'
import { FUEL_TYPE_LABELS } from '@/features/vehicles/utils/fuel-type-labels'
import { formatCurrency } from '@/shared/utils/format-currency'
import { formatCurrencyInput } from '@/shared/utils/format-currency-input'
import { formatDate } from '@/shared/utils/format-date'
import { formatKm } from '@/shared/utils/format-number'
import { MONTH_NAMES } from '@/shared/utils/month-names'

import type { IgnoredLine } from '../../api/types'
import {
  type FuelDraft,
  type ImportDrafts,
  type MaintenanceDraft,
  type MonthDraft,
  monthTotals
} from '../../utils/drafts'

const FUEL_OPTIONS = FUEL_TYPES.map((value) => ({
  value,
  label: FUEL_TYPE_LABELS[value]
}))

const TYPE_OPTIONS = MAINTENANCE_TYPES.map((value) => ({
  value,
  label: MAINTENANCE_TYPE_LABELS[value]
}))

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1 text-[11px] text-destructive">
      <CircleAlert className="size-3" />
      {children}
    </p>
  )
}

function FuelRow({
  draft,
  onChange
}: {
  draft: FuelDraft
  onChange: (next: FuelDraft) => void
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-2 rounded-md border p-2.5',
        !draft.selected && 'opacity-60'
      )}
    >
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={draft.selected}
          onCheckedChange={(checked) =>
            onChange({ ...draft, selected: checked === true })
          }
        />
        <span className="truncate text-muted-foreground">
          {draft.source.text}
        </span>
      </label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_8rem_1fr]">
        <FilterSelect
          value={draft.fuelType}
          onChange={(value) =>
            onChange({ ...draft, fuelType: value as FuelType })
          }
          options={FUEL_OPTIONS}
          className="col-span-2 sm:col-span-1 sm:w-full"
        />
        <Input
          aria-label="Total do mês"
          inputMode="numeric"
          value={draft.totalCost}
          onChange={(e) =>
            onChange({
              ...draft,
              totalCost: formatCurrencyInput(e.target.value)
            })
          }
          className="h-9 text-xs"
        />
        <Input
          aria-label="Dias abastecidos"
          placeholder="Último dia do mês"
          value={draft.days}
          onChange={(e) => onChange({ ...draft, days: e.target.value })}
          className="h-9 text-xs"
        />
      </div>
      {draft.source.duplicate && (
        <Warning>
          Já existe abastecimento com esse valor num desses dias
        </Warning>
      )}
      {draft.source.hasFutureDate && (
        <Warning>Tem dia que ainda não chegou</Warning>
      )}
    </div>
  )
}

function MonthCard({
  month,
  onChange
}: {
  month: MonthDraft
  onChange: (next: MonthDraft) => void
}) {
  const totals = monthTotals(month)

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Fuel className="size-3.5 text-muted-foreground" />
          {MONTH_NAMES[month.month - 1]} de {month.year}
        </CardTitle>
        <CardDescription>
          {totals.count}{' '}
          {totals.count === 1 ? 'abastecimento' : 'abastecimentos'} ·{' '}
          {formatCurrency(totals.fuel)}
          {totals.help > 0 &&
            ` · ajuda ${formatCurrency(totals.help)} · seu bolso ${formatCurrency(Math.max(0, totals.fuel - totals.help))}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {month.fuels.map((fuel, index) => (
          <FuelRow
            key={fuel.key}
            draft={fuel}
            onChange={(next) =>
              onChange({
                ...month,
                fuels: month.fuels.map((item, i) => (i === index ? next : item))
              })
            }
          />
        ))}

        {month.helps.length > 0 && (
          <div className="flex flex-col gap-1.5 pt-1">
            <p className="text-[11px] text-muted-foreground">
              Ajuda no combustível (divide o valor entre os abastecimentos do
              mês)
            </p>
            {month.helps.map((help, index) => (
              <label key={help.key} className="flex items-center gap-2 text-xs">
                <Checkbox
                  checked={help.selected}
                  onCheckedChange={(checked) =>
                    onChange({
                      ...month,
                      helps: month.helps.map((item, i) =>
                        i === index
                          ? { ...item, selected: checked === true }
                          : item
                      )
                    })
                  }
                />
                <span>{help.name}</span>
                <span className="ml-auto tabular-nums">
                  {formatCurrency(help.amount)}
                </span>
              </label>
            ))}
          </div>
        )}

        {totals.error && <Warning>{totals.error}</Warning>}
      </CardContent>
    </Card>
  )
}

function MaintenanceRow({
  draft,
  onChange
}: {
  draft: MaintenanceDraft
  onChange: (next: MaintenanceDraft) => void
}) {
  const { source } = draft

  return (
    <li
      className={cn('flex flex-col gap-2 p-3', !draft.selected && 'opacity-60')}
    >
      <label className="flex items-center gap-2 text-xs">
        <Checkbox
          checked={draft.selected}
          onCheckedChange={(checked) =>
            onChange({ ...draft, selected: checked === true })
          }
        />
        <span className="font-medium">
          {formatDate(source.date)} · {formatKm(source.odometerKm)}
        </span>
        <Badge variant="outline" className="ml-auto">
          {source.items.length} {source.items.length === 1 ? 'item' : 'itens'}
        </Badge>
      </label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_12rem]">
        <Input
          aria-label="Título"
          value={draft.title}
          onChange={(e) => onChange({ ...draft, title: e.target.value })}
          className="h-9 text-xs"
        />
        <FilterSelect
          value={draft.type}
          onChange={(value) =>
            onChange({ ...draft, type: value as MaintenanceType })
          }
          options={TYPE_OPTIONS}
          className="sm:w-full"
        />
      </div>
      <p className="text-[11px] text-muted-foreground">
        {source.items
          .map((item) =>
            item.quantity > 1 ? `${item.quantity}× ${item.name}` : item.name
          )
          .join(' · ')}
      </p>
      {source.duplicate && (
        <Warning>Já existe manutenção nesse dia e km</Warning>
      )}
      {source.isFutureDate && <Warning>Data que ainda não chegou</Warning>}
      {source.isBelowInitialOdometer && (
        <Warning>
          Km abaixo do km de cadastro do carro: ajuste o km inicial do veículo
          para importar
        </Warning>
      )}
      {draft.selected && !draft.title.trim() && (
        <Warning>Informe o título</Warning>
      )}
    </li>
  )
}

interface NotesImportPreviewProps {
  drafts: ImportDrafts
  ignored: IgnoredLine[]
  onChange: (next: ImportDrafts) => void
}

/** Prévia editável do que foi lido na nota: nada é gravado até confirmar */
export function NotesImportPreview({
  drafts,
  ignored,
  onChange
}: NotesImportPreviewProps) {
  return (
    <div data-slot="notes-import-preview" className="flex flex-col gap-4">
      {drafts.months.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 font-medium text-sm">Abastecimentos</h2>
          <p className="px-1 text-[11px] text-muted-foreground">
            Um abastecimento por dia citado, com o total dividido igualmente.
            Entram sem km e sem litros, então ficam fora do km/L.
          </p>
          <div className="grid gap-3 lg:grid-cols-2">
            {drafts.months.map((month, index) => (
              <MonthCard
                key={month.key}
                month={month}
                onChange={(next) =>
                  onChange({
                    ...drafts,
                    months: drafts.months.map((item, i) =>
                      i === index ? next : item
                    )
                  })
                }
              />
            ))}
          </div>
        </section>
      )}

      {drafts.maintenances.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="flex items-center gap-1.5 px-1 font-medium text-sm">
            <Wrench className="size-3.5 text-muted-foreground" />
            Manutenções
          </h2>
          <p className="px-1 text-[11px] text-muted-foreground">
            Entram com valor zero e sem vínculo com os planos preventivos. Edite
            depois para incluir os valores.
          </p>
          <ul className="divide-y rounded-lg border bg-card">
            {drafts.maintenances.map((maintenance, index) => (
              <MaintenanceRow
                key={maintenance.key}
                draft={maintenance}
                onChange={(next) =>
                  onChange({
                    ...drafts,
                    maintenances: drafts.maintenances.map((item, i) =>
                      i === index ? next : item
                    )
                  })
                }
              />
            ))}
          </ul>
        </section>
      )}

      {ignored.length > 0 && (
        <details className="rounded-lg border bg-card p-3 text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            {ignored.length}{' '}
            {ignored.length === 1 ? 'linha ignorada' : 'linhas ignoradas'}
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {ignored.map((line) => (
              <li key={line.line} className="flex flex-wrap gap-x-2">
                <span className="text-muted-foreground tabular-nums">
                  Linha {line.line}
                </span>
                <span className="font-medium">{line.text}</span>
                <span className="text-muted-foreground">· {line.reason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
