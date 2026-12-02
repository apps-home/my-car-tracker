import type { FuelType } from '@/modules/vehicles/domain/fuel-type'

/** Linha de combustível do mês: `605 GASOLINA ( 1, 8, 15 )` */
export interface NotesFuelEntry {
  line: number
  text: string
  fuelType: FuelType
  totalCost: number
  /** Dias do mês citados; vazio quando a linha não lista os dias */
  days: number[]
}

/** Linha `valor + nome` do mês (`100 pai`): candidata a ajuda no combustível */
export interface NotesHelpEntry {
  line: number
  text: string
  name: string
  amount: number
  /**
   * Sugestão para a prévia. Nome todo em maiúsculas (`260 FILTROS`) costuma ser
   * outra despesa, então começa desmarcado.
   */
  suggested: boolean
}

export interface NotesMonth {
  year: number
  /** 1 a 12 */
  month: number
  fuels: NotesFuelEntry[]
  helps: NotesHelpEntry[]
}

export interface NotesMaintenanceItem {
  name: string
  quantity: number
}

/** Bloco `14/07/2026 — 114.000KM` seguido dos itens */
export interface NotesMaintenance {
  line: number
  date: Date
  odometerKm: number
  items: NotesMaintenanceItem[]
}

export interface NotesIgnoredLine {
  line: number
  text: string
  reason: string
}

export interface ParsedNotes {
  months: NotesMonth[]
  maintenances: NotesMaintenance[]
  ignored: NotesIgnoredLine[]
}

const MONTHS = [
  'JANEIRO',
  'FEVEREIRO',
  'MARCO',
  'ABRIL',
  'MAIO',
  'JUNHO',
  'JULHO',
  'AGOSTO',
  'SETEMBRO',
  'OUTUBRO',
  'NOVEMBRO',
  'DEZEMBRO'
]

/** Do mais específico para o mais genérico: "GASOLINA ADITIVADA" antes de "GASOLINA" */
const FUEL_WORDS: [RegExp, FuelType][] = [
  [/^(GASOLINA )?ADITIVADA$/, 'GASOLINE_ADDITIVE'],
  [/^(GASOLINA )?(PREMIUM|PODIUM)$/, 'GASOLINE_PREMIUM'],
  [/^GASOLINA( COMUM)?$/, 'GASOLINE_COMMON'],
  [/^(ETANOL|ALCOOL)$/, 'ETHANOL'],
  [/^DIESEL( S10)?$/, 'DIESEL'],
  [/^GNV$/, 'GNV']
]

const YEAR_LINE = /^(\d{4})\s*:?$/
const MONTH_LINE = /^([A-Z]+)\s*(?:(?:DE\s+)?\/?\s*(\d{4}))?\s*:?$/
const MAINTENANCE_LINE =
  /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?\s*[-–—]+\s*([\d.\s]+?)\s*KM\s*$/
const AMOUNT_LINE = /^(?:R\$\s*)?(\d[\d.,]*)\s+([^()]+?)\s*(?:\(([^)]*)\))?$/
const ITEM_QUANTITY = /^(\d{1,2})\s+(.+)$/

/** Sem acento e em maiúsculas, para comparar palavras-chave */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Tira o marcador de lista (`*`, `-`, `•`) do começo da linha */
function stripBullet(text: string): string {
  return text.replace(/^\s*[*\-•·]\s*/, '').trim()
}

/** `605`, `605,50`, `1.234,50` e `1.234` (milhar) em reais */
export function parseAmount(raw: string): number | null {
  let value = raw

  if (value.includes(',')) {
    value = value.replace(/\./g, '').replace(',', '.')
  } else if (/\.\d{3}$/.test(value)) {
    value = value.replace(/\./g, '')
  }

  const amount = Number(value)

  return Number.isFinite(amount) && amount > 0 ? amount : null
}

function toFuelType(label: string): FuelType | null {
  const normalized = normalize(label)

  return FUEL_WORDS.find(([pattern]) => pattern.test(normalized))?.[1] ?? null
}

function toYear(raw: string): number {
  const year = Number(raw)
  return raw.length === 2 ? 2000 + year : year
}

function isValidDay(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/**
 * Lê as anotações do Notes. Formatos reconhecidos:
 *
 * - Ano: uma linha só com `2025`, que vale para os meses seguintes.
 * - Mês: `NOVEMBRO:` ou `NOVEMBRO 2025:`. Sem ano, vale o último ano visto ou `defaultYear`.
 * - Combustível do mês: `605 GASOLINA ( 1, 8, 15 )`, total e dias abastecidos.
 * - Ajuda do mês: `100 pai`, valor e quem ajudou.
 * - Manutenção: `14/07/2026 — 114.000KM` e, nas linhas seguintes, um item por linha
 *   (`2 PNEUS (DIANTEIRO)` vira quantidade 2). Uma linha em branco depois dos itens
 *   fecha o bloco.
 *
 * O resto vai para `ignored`, com o motivo, para a prévia mostrar.
 */
export function parseNotes(text: string, defaultYear: number): ParsedNotes {
  const months: NotesMonth[] = []
  const maintenances: NotesMaintenance[] = []
  const ignored: NotesIgnoredLine[] = []

  let year = defaultYear
  let currentMonth: NotesMonth | null = null
  let currentMaintenance: NotesMaintenance | null = null

  const lines = text.split(/\r?\n/)

  lines.forEach((rawLine, index) => {
    const line = index + 1
    const content = stripBullet(rawLine)

    // Linha em branco fecha o bloco de manutenção, mas só depois do primeiro item
    // (é comum deixar uma linha em branco logo abaixo do cabeçalho)
    if (!content) {
      if (currentMaintenance?.items.length) {
        currentMaintenance = null
      }
      return
    }

    const normalized = normalize(content)
    const ignore = (reason: string) =>
      ignored.push({ line, text: content, reason })

    const yearMatch = YEAR_LINE.exec(normalized)

    if (yearMatch) {
      year = Number(yearMatch[1])
      currentMaintenance = null
      return
    }

    const monthMatch = MONTH_LINE.exec(normalized)
    const monthIndex = monthMatch ? MONTHS.indexOf(monthMatch[1]) : -1

    if (monthMatch && monthIndex >= 0) {
      if (monthMatch[2]) {
        year = Number(monthMatch[2])
      }

      currentMaintenance = null
      currentMonth = { year, month: monthIndex + 1, fuels: [], helps: [] }
      months.push(currentMonth)
      return
    }

    const maintenanceMatch = MAINTENANCE_LINE.exec(normalized)

    if (maintenanceMatch) {
      const [, day, month, rawYear, rawKm] = maintenanceMatch
      const maintenanceYear = rawYear ? toYear(rawYear) : year
      const odometerKm = Number(rawKm.replace(/[.\s]/g, ''))

      if (!isValidDay(maintenanceYear, Number(month), Number(day))) {
        currentMaintenance = null
        ignore('Data inválida')
        return
      }

      currentMaintenance = {
        line,
        date: new Date(
          Date.UTC(maintenanceYear, Number(month) - 1, Number(day))
        ),
        odometerKm,
        items: []
      }
      maintenances.push(currentMaintenance)
      return
    }

    if (currentMaintenance) {
      const quantityMatch = ITEM_QUANTITY.exec(content)

      currentMaintenance.items.push(
        quantityMatch
          ? {
              name: quantityMatch[2].trim(),
              quantity: Number(quantityMatch[1])
            }
          : { name: content, quantity: 1 }
      )
      return
    }

    const amountMatch = AMOUNT_LINE.exec(content)

    if (!amountMatch) {
      ignore('Formato não reconhecido')
      return
    }

    if (!currentMonth) {
      ignore('Fora de um mês (falta uma linha como "NOVEMBRO:")')
      return
    }

    const [, rawAmount, label, rawDays] = amountMatch
    const amount = parseAmount(rawAmount)

    if (amount === null) {
      ignore('Valor inválido')
      return
    }

    const fuelType = toFuelType(label)

    if (fuelType) {
      const days = (rawDays ?? '')
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map(Number)

      const month: NotesMonth = currentMonth
      const invalid = days.filter(
        (day) =>
          !Number.isInteger(day) || !isValidDay(month.year, month.month, day)
      )

      if (invalid.length) {
        ignore(`Dia inexistente no mês: ${invalid.join(', ')}`)
        return
      }

      currentMonth.fuels.push({
        line,
        text: content,
        fuelType,
        totalCost: amount,
        days: [...new Set(days)].sort((a, b) => a - b)
      })
      return
    }

    if (rawDays !== undefined) {
      ignore('Combustível não reconhecido')
      return
    }

    currentMonth.helps.push({
      line,
      text: content,
      name: label.trim(),
      amount,
      suggested: label !== label.toUpperCase()
    })
  })

  return {
    months: months.filter(
      (month) => month.fuels.length > 0 || month.helps.length > 0
    ),
    maintenances,
    ignored
  }
}
