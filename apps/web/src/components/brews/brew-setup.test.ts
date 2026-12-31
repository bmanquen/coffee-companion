import { isRedirect } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'
import { makeBrewingDevice, makeCoffee, makeGrinder } from '@/test/factories'
import { redirectToMissingSetup } from './brew-setup'

function device(typeName: string) {
  const made = makeBrewingDevice()
  return { ...made, type: { ...made.type, name: typeName } }
}

function redirectFrom(run: () => void) {
  try {
    run()
  } catch (thrown) {
    if (isRedirect(thrown)) return thrown.options
    throw thrown
  }
  return null
}

describe('redirectToMissingSetup', () => {
  it('lets the log form open once the method has a coffee, grinder and device', () => {
    expect(
      redirectFrom(() =>
        redirectToMissingSetup('pourover', {
          coffees: [makeCoffee()],
          grinders: [makeGrinder()],
          devices: [device('Pour Over')],
        }),
      ),
    ).toBeNull()
  })

  it('sends the log form to the first missing step', () => {
    expect(
      redirectFrom(() =>
        redirectToMissingSetup('espresso', {
          coffees: [makeCoffee()],
          grinders: [],
          devices: [],
        }),
      ),
    ).toMatchObject({
      to: '/equipment/grinders/new',
      search: { from: 'setup' },
    })
  })

  it("counts only devices of the method's type", () => {
    expect(
      redirectFrom(() =>
        redirectToMissingSetup('pourover', {
          coffees: [makeCoffee()],
          grinders: [makeGrinder()],
          devices: [device('Espresso')],
        }),
      ),
    ).toMatchObject({
      to: '/equipment/brewing-devices/new',
      search: { from: 'setup', type: 'Pour Over' },
    })
  })
})
