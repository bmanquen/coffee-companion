import { espressoDevicesFrom } from './devices'

describe('espressoDevicesFrom', () => {
  it('keeps only Espresso-type brewing devices', () => {
    expect(
      espressoDevicesFrom([
        {
          id: 'esp',
          name: 'Linea Mini',
          brand: 'La Marzocco',
          type: { name: 'Espresso' },
        },
        {
          id: 'aero',
          name: 'Go',
          brand: 'AeroPress',
          type: { name: 'AeroPress' },
        },
      ]),
    ).toStrictEqual([
      {
        id: 'esp',
        name: 'Linea Mini',
        label: 'Linea Mini · La Marzocco',
        detail: 'La Marzocco',
      },
    ])
  })

  it('leaves out a brand the name already carries', () => {
    expect(
      espressoDevicesFrom([
        {
          id: 'toddy',
          name: 'Toddy Pro',
          brand: 'toddy',
          type: { name: 'Espresso' },
        },
      ]),
    ).toStrictEqual([{ id: 'toddy', name: 'Toddy Pro' }])
  })

  it('keeps a brand that only appears inside a word of the name', () => {
    expect(
      espressoDevicesFrom([
        {
          id: 'core',
          name: 'Encore ESP',
          brand: 'Core',
          type: { name: 'Espresso' },
        },
      ]),
    ).toStrictEqual([
      {
        id: 'core',
        name: 'Encore ESP',
        label: 'Encore ESP · Core',
        detail: 'Core',
      },
    ])
  })

  it('leaves out a brand the name carries next to punctuation', () => {
    expect(
      espressoDevicesFrom([
        {
          id: 'b',
          name: 'Barista-Pro (Breville)',
          brand: 'Breville',
          type: { name: 'Espresso' },
        },
      ]),
    ).toStrictEqual([{ id: 'b', name: 'Barista-Pro (Breville)' }])
  })
})
