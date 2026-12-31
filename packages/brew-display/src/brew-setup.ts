export type BrewSetupMethod =
  'espresso' | 'pourover' | 'frenchpress' | 'aeropress' | 'coldbrew'

export type BrewSetupStepId = 'coffee' | 'grinder' | 'device'

export type BrewSetupStep = {
  id: BrewSetupStepId
  label: string
  done: boolean
}

export const BREW_SETUP_HEADING = 'Get ready for your first brew'
export const BREW_SETUP_INTRO = 'Add these first, then log your brew from here.'
export const ADD_A_COFFEE = 'Add a coffee'

const DEVICE_STEP: Record<BrewSetupMethod, string> = {
  espresso: 'Add an espresso machine',
  pourover: 'Add a pour over dripper',
  frenchpress: 'Add a French press',
  aeropress: 'Add an AeroPress',
  coldbrew: 'Add a cold brew maker',
}

export function brewSetupSteps(
  method: BrewSetupMethod,
  has: Record<BrewSetupStepId, boolean>,
): Array<BrewSetupStep> {
  return [
    { id: 'coffee', label: ADD_A_COFFEE, done: has.coffee },
    { id: 'grinder', label: 'Add a grinder', done: has.grinder },
    { id: 'device', label: DEVICE_STEP[method], done: has.device },
  ]
}

export function firstMissingStep(
  steps: Array<BrewSetupStep>,
): BrewSetupStep | null {
  return steps.find((step) => !step.done) ?? null
}
