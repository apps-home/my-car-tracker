'use client'

import { Button } from '@lib/ui/components/button'
import { DatePicker } from '@lib/ui/components/DatePicker'
import { FilterSelect } from '@lib/ui/components/FilterSelect'
import { Input } from '@lib/ui/components/input'
import { Skeleton } from '@lib/ui/components/skeleton'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'

import {
  FUEL_TYPES,
  type FuelType,
  type Vehicle
} from '@/features/vehicles/api/types'
import { FUEL_TYPE_LABELS } from '@/features/vehicles/utils/fuel-type-labels'
import { FormField } from '@/shared/components/FormField'
import { ResponsiveDialog } from '@/shared/components/ResponsiveDialog'
import { formatCurrency } from '@/shared/utils/format-currency'
import {
  toDateInputValue,
  todayDateInputValue
} from '@/shared/utils/format-date'
import { parseDecimal, toDecimalInput } from '@/shared/utils/parse-decimal'
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod
} from '@/shared/utils/payment-methods'

import type { FuelLog } from '../../api/types'
import {
  useCreateFuelLog,
  useFuelLogs,
  useUpdateFuelLog
} from '../../hooks/use-fuel-logs'
import {
  TANK_LEVEL_FULL,
  TANK_LEVEL_OPTIONS,
  TANK_LEVEL_UNKNOWN
} from '../../utils/tank-level'

interface FuelLogFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  vehicle: Vehicle
  /** Sem abastecimento, o formulário registra um novo */
  fuelLog?: FuelLog | null
}

// A partir de 90% da capacidade, o abastecimento provavelmente completou o tanque
const FULL_TANK_RATIO = 0.9

const NO_PAYMENT = 'NONE'

function initialTankLevel(fuelLog?: FuelLog | null) {
  if (fuelLog?.isFullTank) return TANK_LEVEL_FULL

  return fuelLog?.tankLevelPercent != null
    ? String(fuelLog.tankLevelPercent)
    : TANK_LEVEL_UNKNOWN
}

function tankLevelHint(tankLevel: string, capacity: number | null) {
  if (tankLevel === TANK_LEVEL_FULL) return 'Usado no km/L exato'

  return capacity
    ? 'Estima o km/L sem encher o tanque'
    : 'Para estimar o km/L, informe a capacidade do tanque no veículo'
}

const FUEL_TYPE_OPTIONS = FUEL_TYPES.map((value) => ({
  value,
  label: FUEL_TYPE_LABELS[value]
}))

const PAYMENT_OPTIONS = [
  { value: NO_PAYMENT, label: 'Não informado' },
  ...PAYMENT_METHODS.map((value) => ({
    value,
    label: PAYMENT_METHOD_LABELS[value]
  }))
]

function round(value: number, digits: number) {
  const factor = 10 ** digits
  return Math.round((value + Number.EPSILON) * factor) / factor
}

export function FuelLogFormDialog({
  open,
  onOpenChange,
  vehicle,
  fuelLog
}: FuelLogFormDialogProps) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={fuelLog ? 'Editar abastecimento' : 'Novo abastecimento'}
      description={vehicle.name}
    >
      {open && (
        <FuelLogFormLoader
          key={fuelLog?.id ?? 'new'}
          vehicle={vehicle}
          fuelLog={fuelLog}
          onDone={() => onOpenChange(false)}
        />
      )}
    </ResponsiveDialog>
  )
}

/** Espera o último abastecimento para sugerir o combustível usado da última vez */
function FuelLogFormLoader({
  vehicle,
  fuelLog,
  onDone
}: {
  vehicle: Vehicle
  fuelLog?: FuelLog | null
  onDone: () => void
}) {
  const { data: fuelLogs, isLoading } = useFuelLogs(
    { vehicleId: vehicle.id },
    !fuelLog
  )

  if (!fuelLog && isLoading) {
    return (
      <div className="grid gap-3">
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
      </div>
    )
  }

  return (
    <FuelLogForm
      vehicle={vehicle}
      fuelLog={fuelLog}
      lastFuelType={fuelLogs?.[0]?.fuelType}
      onDone={onDone}
    />
  )
}

function FuelLogForm({
  vehicle,
  fuelLog,
  lastFuelType,
  onDone
}: {
  vehicle: Vehicle
  fuelLog?: FuelLog | null
  lastFuelType?: FuelType
  onDone: () => void
}) {
  const [date, setDate] = useState(
    fuelLog ? toDateInputValue(fuelLog.date) : todayDateInputValue()
  )
  const [odometerKm, setOdometerKm] = useState(
    fuelLog?.odometerKm != null ? String(fuelLog.odometerKm) : ''
  )
  // Importado do Notes: km, litros e preço podem continuar vazios na edição
  const isImported =
    !!fuelLog && (fuelLog.odometerKm === null || fuelLog.liters === null)
  const [fuelType, setFuelType] = useState<FuelType>(
    fuelLog?.fuelType ?? lastFuelType ?? vehicle.defaultFuelType
  )
  const [liters, setLiters] = useState(toDecimalInput(fuelLog?.liters, 3))
  const [price, setPrice] = useState(toDecimalInput(fuelLog?.pricePerLiter, 3))
  const [total, setTotal] = useState(toDecimalInput(fuelLog?.totalCost, 2))
  // Qual dos dois o usuário digitou por último decide o que é calculado
  const [lastEdited, setLastEdited] = useState<'liters' | 'total'>('liters')
  const [tankLevel, setTankLevel] = useState(initialTankLevel(fuelLog))
  // Depois que o usuário escolhe o nível, a sugestão automática para
  const [isTankLevelTouched, setIsTankLevelTouched] = useState(!!fuelLog)
  const [reimbursed, setReimbursed] = useState(
    fuelLog?.reimbursedAmount ? toDecimalInput(fuelLog.reimbursedAmount, 2) : ''
  )
  const [sharedWith, setSharedWith] = useState(fuelLog?.sharedWith ?? '')
  const [gasStationName, setGasStationName] = useState(
    fuelLog?.gasStationName ?? ''
  )
  const [paymentMethod, setPaymentMethod] = useState<string>(
    fuelLog?.paymentMethod ?? NO_PAYMENT
  )
  const [notes, setNotes] = useState(fuelLog?.notes ?? '')

  const { mutateAsync: createFuelLog, isPending: isCreating } =
    useCreateFuelLog()
  const { mutateAsync: updateFuelLog, isPending: isUpdating } =
    useUpdateFuelLog()
  const isPending = isCreating || isUpdating

  /** Num abastecimento novo, marca "tanque cheio" quando os litros chegam a 90% do tanque */
  function suggestFullTank(litersValue: number | null) {
    const capacity = vehicle.fuelTankCapacityLiters

    if (isTankLevelTouched || !capacity || !litersValue) return

    setTankLevel(
      litersValue >= capacity * FULL_TANK_RATIO
        ? TANK_LEVEL_FULL
        : TANK_LEVEL_UNKNOWN
    )
  }

  function handleLitersChange(value: string) {
    setLiters(value)
    setLastEdited('liters')

    const litersValue = parseDecimal(value)
    const priceValue = parseDecimal(price)

    suggestFullTank(litersValue)

    if (litersValue && priceValue) {
      setTotal(toDecimalInput(round(litersValue * priceValue, 2), 2))
    }
  }

  function handlePriceChange(value: string) {
    setPrice(value)

    const priceValue = parseDecimal(value)
    if (!priceValue) return

    const litersValue = parseDecimal(liters)
    const totalValue = parseDecimal(total)

    if (lastEdited === 'total' && totalValue) {
      const computedLiters = round(totalValue / priceValue, 3)
      setLiters(toDecimalInput(computedLiters, 3))
      suggestFullTank(computedLiters)
    } else if (litersValue) {
      setTotal(toDecimalInput(round(litersValue * priceValue, 2), 2))
    }
  }

  function handleTotalChange(value: string) {
    setTotal(value)
    setLastEdited('total')

    const totalValue = parseDecimal(value)
    const priceValue = parseDecimal(price)

    if (totalValue && priceValue) {
      const computedLiters = round(totalValue / priceValue, 3)
      setLiters(toDecimalInput(computedLiters, 3))
      suggestFullTank(computedLiters)
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    const odometer = Number(odometerKm.replace(/\D/g, ''))
    const hasOdometer = !!odometerKm.trim()
    const litersValue = parseDecimal(liters)
    const priceValue = parseDecimal(price)
    const totalValue = parseDecimal(total)
    const reimbursedValue = parseDecimal(reimbursed) ?? 0

    if (!date) {
      toast.error('Informe a data')
      return
    }

    if (
      (!hasOdometer && !isImported) ||
      (hasOdometer && !Number.isInteger(odometer))
    ) {
      toast.error('Informe o km do painel')
      return
    }

    if (hasOdometer && odometer < vehicle.initialOdometerKm) {
      toast.error(
        `O km não pode ser menor que o de cadastro do carro (${vehicle.initialOdometerKm.toLocaleString('pt-BR')} km)`
      )
      return
    }

    const hasLiters = !!litersValue && litersValue > 0
    const hasPrice = !!priceValue && priceValue > 0
    // Importado sem litros e preço: vale só o total pago
    const keepsWithoutLiters = isImported && !liters.trim() && !price.trim()

    if (!keepsWithoutLiters && (!hasLiters || !hasPrice)) {
      toast.error('Informe os litros e o preço por litro')
      return
    }

    const computedTotal =
      totalValue && totalValue > 0
        ? round(totalValue, 2)
        : hasLiters && hasPrice
          ? round((litersValue as number) * (priceValue as number), 2)
          : 0

    if (computedTotal <= 0) {
      toast.error('Informe o total pago')
      return
    }

    if (reimbursedValue < 0 || reimbursedValue > computedTotal) {
      toast.error('O valor de ajuda não pode ser maior que o total abastecido')
      return
    }

    const dto = {
      date,
      odometerKm: hasOdometer ? odometer : null,
      fuelType,
      liters: keepsWithoutLiters ? null : round(litersValue as number, 3),
      pricePerLiter: keepsWithoutLiters ? null : round(priceValue as number, 3),
      totalCost: computedTotal,
      reimbursedAmount: reimbursedValue > 0 ? round(reimbursedValue, 2) : 0,
      sharedWith: sharedWith.trim() || null,
      isFullTank: tankLevel === TANK_LEVEL_FULL,
      tankLevelPercent:
        tankLevel === TANK_LEVEL_FULL || tankLevel === TANK_LEVEL_UNKNOWN
          ? null
          : Number(tankLevel),
      gasStationName: gasStationName.trim() || null,
      paymentMethod:
        paymentMethod === NO_PAYMENT ? null : (paymentMethod as PaymentMethod),
      notes: notes.trim() || null
    }

    try {
      if (fuelLog) {
        await updateFuelLog({ id: fuelLog.id, dto })
      } else {
        // Um abastecimento novo sempre tem km, litros e preço (validados acima)
        await createFuelLog({
          ...dto,
          odometerKm: odometer,
          liters: dto.liters as number,
          pricePerLiter: dto.pricePerLiter as number,
          vehicleId: vehicle.id
        })
      }

      onDone()
    } catch {
      // o erro já é exibido pelo toast do hook
    }
  }

  const totalPreview = parseDecimal(total)
  const reimbursedPreview = parseDecimal(reimbursed) ?? 0
  const netPreview =
    totalPreview != null ? Math.max(0, totalPreview - reimbursedPreview) : null

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2"
    >
      <FormField id="fuel-date" label="Data">
        <DatePicker id="fuel-date" value={date} onChange={setDate} />
      </FormField>
      <FormField
        id="fuel-odometer"
        label="Km do painel"
        hint={
          isImported
            ? 'Opcional: importado sem km'
            : `Atual: ${vehicle.currentOdometerKm.toLocaleString('pt-BR')} km`
        }
      >
        <Input
          id="fuel-odometer"
          inputMode="numeric"
          placeholder={`≥ ${vehicle.currentOdometerKm}`}
          value={odometerKm}
          onChange={(e) => setOdometerKm(e.target.value)}
          autoFocus={!fuelLog}
        />
      </FormField>
      <FormField
        id="fuel-type"
        label="Combustível"
        className="min-[400px]:col-span-2"
      >
        <FilterSelect
          value={fuelType}
          onChange={(value) => setFuelType(value as FuelType)}
          options={FUEL_TYPE_OPTIONS}
          className="sm:w-full"
        />
      </FormField>
      <FormField id="fuel-liters" label="Litros">
        <Input
          id="fuel-liters"
          inputMode="decimal"
          placeholder="42,35"
          value={liters}
          onChange={(e) => handleLitersChange(e.target.value)}
        />
      </FormField>
      <FormField id="fuel-price" label="Preço por litro">
        <Input
          id="fuel-price"
          inputMode="decimal"
          placeholder="5,899"
          value={price}
          onChange={(e) => handlePriceChange(e.target.value)}
        />
      </FormField>
      <FormField
        id="fuel-total"
        label="Total pago"
        hint={totalPreview ? formatCurrency(totalPreview) : 'Calculado sozinho'}
      >
        <Input
          id="fuel-total"
          inputMode="decimal"
          placeholder="249,82"
          value={total}
          onChange={(e) => handleTotalChange(e.target.value)}
        />
      </FormField>
      <FormField
        id="fuel-tank-level"
        label="Ponteiro depois de abastecer"
        hint={tankLevelHint(tankLevel, vehicle.fuelTankCapacityLiters)}
      >
        <FilterSelect
          value={tankLevel}
          onChange={(value) => {
            setTankLevel(value)
            setIsTankLevelTouched(true)
          }}
          options={TANK_LEVEL_OPTIONS}
          className="sm:w-full"
        />
      </FormField>
      <FormField id="fuel-station" label="Posto">
        <Input
          id="fuel-station"
          placeholder="Opcional"
          value={gasStationName}
          onChange={(e) => setGasStationName(e.target.value)}
        />
      </FormField>
      <FormField id="fuel-payment" label="Pagamento">
        <FilterSelect
          value={paymentMethod}
          onChange={setPaymentMethod}
          options={PAYMENT_OPTIONS}
          className="sm:w-full"
        />
      </FormField>
      <FormField
        id="fuel-reimbursed"
        label="Ajuda / divisão (R$)"
        hint={
          reimbursedPreview > 0 && netPreview != null
            ? `Do seu bolso: ${formatCurrency(netPreview)}`
            : 'Opcional'
        }
      >
        <Input
          id="fuel-reimbursed"
          inputMode="decimal"
          placeholder="0,00"
          value={reimbursed}
          onChange={(e) => setReimbursed(e.target.value)}
        />
      </FormField>
      <FormField id="fuel-shared-with" label="Quem ajudou">
        <Input
          id="fuel-shared-with"
          placeholder="Ex.: Pai, Mãe, Annalik"
          value={sharedWith}
          onChange={(e) => setSharedWith(e.target.value)}
        />
      </FormField>
      <FormField
        id="fuel-notes"
        label="Observações"
        className="min-[400px]:col-span-2"
      >
        <Input
          id="fuel-notes"
          placeholder="Opcional"
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormField>
      <p className="text-muted-foreground text-xs min-[400px]:col-span-2">
        Entre dois tanques cheios, o consumo (km/L) é exato. Nos parciais, ele é
        estimado pelo ponteiro; se o trecho for curto, entra no próximo.
      </p>
      <Button
        type="submit"
        disabled={isPending}
        className="min-[400px]:col-span-2"
      >
        {isPending && <Loader2 className="size-3.5 animate-spin" />}
        {fuelLog ? 'Salvar alterações' : 'Registrar abastecimento'}
      </Button>
    </form>
  )
}
