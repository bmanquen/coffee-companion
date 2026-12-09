import { SHOT_IDEMPOTENCY_DELETED } from '@coffee-companion/api/lib/espresso'
import { Stack, router, useIsFocused } from 'expo-router'
import { DismissTo } from '../../src/home/dismiss-to'
import { apiErrorMessage, mayHaveCommitted } from '../../src/api-error'
import { LOADING_SHOTS } from '../../src/espresso/copy'
import { ShotForm } from '../../src/espresso/ShotForm'
import { Loading } from '../../src/home/loading'
import { useSignedIn } from '../../src/home/signed-in'
import { useLeaveWhenFocused } from '../../src/home/use-leave'
import type { PrefillSource } from '../../src/espresso/ShotForm'

export default function LogShot() {
  const focused = useIsFocused()
  const { userId, apis, espresso, idempotencyKeys, unresolvedSaves } =
    useSignedIn()
  const leave = useLeaveWhenFocused()
  const {
    catalog,
    catalogLoading,
    busy,
    saveError,
    loadPrefill,
    save,
    clearSaveError,
  } = espresso
  if (!catalog) {
    return catalogLoading ? (
      <Loading label={LOADING_SHOTS} />
    ) : (
      <DismissTo href="/" />
    )
  }
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !busy }} />
      <ShotForm
        active={focused}
        catalog={catalog}
        busy={busy}
        error={saveError}
        loadPrefill={loadPrefill}
        idempotencyKeys={idempotencyKeys}
        unresolvedSaves={unresolvedSaves}
        dialedIn={apis.dialedIn}
        userId={userId}
        onBack={() => {
          clearSaveError()
          router.back()
        }}
        onClearError={clearSaveError}
        onSubmit={(input) => {
          const forgetKey = () => {
            for (const [draft, key] of idempotencyKeys) {
              if (key === input.idempotencyKey) idempotencyKeys.delete(draft)
            }
            unresolvedSaves.get(input.coffeeId)?.delete(input.idempotencyKey)
          }
          save(
            input,
            () => {
              forgetKey()
              leave(() => router.back())
            },
            // That shot is gone for good, so the next Log saves a new one.
            (error) => {
              if (apiErrorMessage(error, '') === SHOT_IDEMPOTENCY_DELETED) {
                forgetKey()
              } else if (mayHaveCommitted(error)) {
                // Its retry must replay it, so later prefills fill this.
                const forCoffee =
                  unresolvedSaves.get(input.coffeeId) ??
                  new Map<string, PrefillSource>()
                forCoffee.delete(input.idempotencyKey)
                forCoffee.set(input.idempotencyKey, {
                  grinderId: input.grinderId,
                  brewingDeviceId: input.brewingDeviceId,
                  roastDate: input.roastDate,
                })
                unresolvedSaves.set(input.coffeeId, forCoffee)
              }
            },
          )
        }}
      />
    </>
  )
}
