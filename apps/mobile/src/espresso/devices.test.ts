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
})
