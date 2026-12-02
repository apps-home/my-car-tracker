import { describe, expect, it } from 'vitest'

import { parseAmount, parseNotes } from './notes-parser'

const FUEL_NOTE = `NOVEMBRO:

* 605 GASOLINA ( 1, 8, 15, 19, 25, 26 )
* 100 pai
* 154 casa

* 260 FILTROS`

const MAINTENANCE_NOTE = `14/07/2026 — 114.000KM 

* ÓLEO 5w30 MOTORCRAFT
* FILTRO DE ÓLEO
* FILTRO DE AR


21/07/2026 — 114.200KM 

* ALINHAMENTO
* 2 PNEUS (DIANTEIRO)`

describe('parseNotes', () => {
  it('should read the fuel of the month with the days and the helps', () => {
    const result = parseNotes(FUEL_NOTE, 2026)

    expect(result.months).toEqual([
      {
        year: 2026,
        month: 11,
        fuels: [
          {
            line: 3,
            text: '605 GASOLINA ( 1, 8, 15, 19, 25, 26 )',
            fuelType: 'GASOLINE_COMMON',
            totalCost: 605,
            days: [1, 8, 15, 19, 25, 26]
          }
        ],
        helps: [
          expect.objectContaining({
            name: 'pai',
            amount: 100,
            suggested: true
          }),
          expect.objectContaining({
            name: 'casa',
            amount: 154,
            suggested: true
          }),
          expect.objectContaining({
            name: 'FILTROS',
            amount: 260,
            suggested: false
          })
        ]
      }
    ])
    expect(result.ignored).toEqual([])
  })

  it('should read maintenance blocks with their items', () => {
    const result = parseNotes(MAINTENANCE_NOTE, 2026)

    expect(result.maintenances).toEqual([
      {
        line: 1,
        date: new Date('2026-07-14T00:00:00Z'),
        odometerKm: 114_000,
        items: [
          { name: 'ÓLEO 5w30 MOTORCRAFT', quantity: 1 },
          { name: 'FILTRO DE ÓLEO', quantity: 1 },
          { name: 'FILTRO DE AR', quantity: 1 }
        ]
      },
      {
        line: 8,
        date: new Date('2026-07-21T00:00:00Z'),
        odometerKm: 114_200,
        items: [
          { name: 'ALINHAMENTO', quantity: 1 },
          { name: 'PNEUS (DIANTEIRO)', quantity: 2 }
        ]
      }
    ])
  })

  it('should close a maintenance block at the blank line after its items', () => {
    const result = parseNotes(
      '10/03/2026 — 100.000KM\n* BATERIA\n\n* 50 lavagem',
      2026
    )

    expect(result.maintenances[0].items).toEqual([
      { name: 'BATERIA', quantity: 1 }
    ])
    expect(result.ignored[0].reason).toBe(
      'Fora de um mês (falta uma linha como "NOVEMBRO:")'
    )
  })

  it('should take the year from a year line or from the month header', () => {
    const result = parseNotes(
      '2025\nOUTUBRO:\n* 300 ETANOL (3)\nMarço 2024:\n* 200 gasolina aditivada (10)',
      2026
    )

    expect(
      result.months.map(({ year, month, fuels }) => [
        year,
        month,
        fuels[0].fuelType
      ])
    ).toEqual([
      [2025, 10, 'ETHANOL'],
      [2024, 3, 'GASOLINE_ADDITIVE']
    ])
  })

  it('should keep a fuel line without days and use thousands separators', () => {
    const result = parseNotes('DEZEMBRO:\n* 1.234,50 GASOLINA', 2025)

    expect(result.months[0].fuels[0]).toMatchObject({
      totalCost: 1234.5,
      days: []
    })
  })

  it('should report the lines it could not read', () => {
    const result = parseNotes(
      '* 100 GASOLINA (2)\nFEVEREIRO:\n* 100 GASOLINA (30)\n* 50 querosene (3)\nanotação solta',
      2026
    )

    expect(result.ignored.map(({ line, reason }) => [line, reason])).toEqual([
      [1, 'Fora de um mês (falta uma linha como "NOVEMBRO:")'],
      [3, 'Dia inexistente no mês: 30'],
      [4, 'Combustível não reconhecido'],
      [5, 'Formato não reconhecido']
    ])
    expect(result.months).toEqual([])
  })
})

describe('parseAmount', () => {
  it('should read Brazilian amounts', () => {
    expect(parseAmount('605')).toBe(605)
    expect(parseAmount('605,5')).toBe(605.5)
    expect(parseAmount('1.234')).toBe(1234)
    expect(parseAmount('1.234,56')).toBe(1234.56)
    expect(parseAmount('12.5')).toBe(12.5)
    expect(parseAmount('0')).toBeNull()
  })
})
