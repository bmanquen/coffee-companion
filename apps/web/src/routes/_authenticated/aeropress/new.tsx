import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
} from '@coffee-companion/api/lib/text-limits'
import { useRef } from 'react'
import { calendarDateFromLocalDate } from '@coffee-companion/api/lib/calendar-date'
import { insertAeropressBrewSchema } from '@coffee-companion/api/db/zod'
import { AEROPRESS_DEVICE_TYPE } from '@coffee-companion/api/lib/aeropress'
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { MinutesSecondsInput } from '@/components/form/minutes-seconds-input'
import { brewsLogLocation } from '@/components/brews/methods'
import { DeviceDialedInReference } from '@/components/brews/device-dialed-in-reference'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { roastDateNotAfter } from '@/components/form/roast-date'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useMounted } from '@/hooks/use-mounted'
import { useBrewingDeviceSelect } from '@/hooks/use-brewing-device-select'
import { useSearchSelectResource } from '@/hooks/use-search-select-resource'
import {
  AddCoffeeLink,
  redirectToMissingSetup,
} from '@/components/brews/brew-setup'
import { useTRPC } from '@/integrations/trpc/react'
import { track } from '@/lib/analytics'
import { submitFormMutation } from '@/lib/form-error'
import type { z } from 'zod'

export const Route = createFileRoute('/_authenticated/aeropress/new')({
  loader: async ({ context }) => {
    const coffees = await context.queryClient.ensureQueryData(
      context.trpc.coffee.getAll.queryOptions(),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.aeropressMethod.list.queryOptions(),
    )
    const grinders = await context.queryClient.ensureQueryData(
      context.trpc.grinder.list.queryOptions(),
    )
    const devices = await context.queryClient.ensureQueryData(
      context.trpc.brewingDevice.list.queryOptions(),
    )
    // Used to prefill the form from the coffee's most recent brew.
    await context.queryClient.ensureQueryData(
      context.trpc.aeropressBrew.getAll.queryOptions(),
    )
    redirectToMissingSetup('aeropress', { coffees, grinders, devices })
  },
  component: NewAeropressBrew,
})

function NewAeropressBrew() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const { data: coffees } = useSuspenseQuery(trpc.coffee.getAll.queryOptions())
  const coffee = useSearchSelectResource(coffees)

  const { data: brews } = useSuspenseQuery(
    trpc.aeropressBrew.getAll.queryOptions(),
  )

  const createMethod = useMutation(
    trpc.aeropressMethod.create.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.aeropressMethod.list.queryOptions())
      },
    }),
  )
  const { data: methods } = useSuspenseQuery(
    trpc.aeropressMethod.list.queryOptions(),
  )
  // Methods are user-extensible: typing a new one adds it on the fly.
  const method = useSearchSelectResource(methods, (name) =>
    createMethod.mutateAsync({ name }),
  )

  const { data: grinders } = useSuspenseQuery(trpc.grinder.list.queryOptions())
  const grinder = useSearchSelectResource(grinders)

  // AeroPress brews must be logged on an AeroPress-type device (enforced again
  // server-side in aeropressBrew.create).
  const brewingDevice = useBrewingDeviceSelect(AEROPRESS_DEVICE_TYPE)

  // A save that settles after the user left the form must not navigate.
  const mounted = useMounted()
  // Set before the save settles, so a submit racing the re-render sees it.
  const saveSucceeded = useRef(false)

  const createBrew = useMutation(
    trpc.aeropressBrew.create.mutationOptions({
      onSuccess: () => {
        saveSucceeded.current = true
        queryClient.invalidateQueries(trpc.aeropressBrew.getAll.queryOptions())
        track('brew_logged', { method: 'aeropress' })
        if (mounted.current) navigate(brewsLogLocation('aeropress'))
      },
    }),
  )

  const defaultBrew: z.input<typeof insertAeropressBrewSchema> = {
    coffeeId: '',
    methodId: '',
    grinderId: '',
    brewingDeviceId: '',
    roastDate: null,
    dose: '',
    water: '',
    steepTime: null,
    grindSetting: '',
    notes: null,
  }

  const form = useAppForm({
    defaultValues: defaultBrew,
    validators: {
      onChange: insertAeropressBrewSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(form, createBrew.mutateAsync, {
        ...value,
        brewedOn: calendarDateFromLocalDate(new Date()),
      })
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Log AeroPress Brew</H1>
      <form
        className="w-full max-w-md flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          // The saved brew's create has no idempotency key, so another
          // submit before Brews opens would save it twice.
          if (saveSucceeded.current) return
          form.handleSubmit()
        }}
      >
        <form.AppField
          name="coffeeId"
          listeners={{
            // Carry the setup and roast date forward from the coffee's most
            // recent brew. The recipe (dose/water/steep/grind) is left blank so
            // it's entered fresh each brew.
            onChange: ({ value }) => {
              // A Sealed Brew carries no settings to carry forward.
              const latest = brews.find(
                (b) => b.coffeeId === value && !b.sealed,
              )
              if (!latest?.grinderId || !latest.brewingDeviceId) return
              if (latest.methodId) {
                form.setFieldValue('methodId', latest.methodId)
              }
              form.setFieldValue('grinderId', latest.grinderId)
              form.setFieldValue('brewingDeviceId', latest.brewingDeviceId)
              form.setFieldValue('roastDate', latest.roastDate)
            },
          }}
        >
          {(field) => (
            <field.SearchSelect
              label="Coffee"
              {...coffee}
              emptyAction={<AddCoffeeLink />}
            />
          )}
        </form.AppField>
        <form.AppField name="methodId">
          {(field) => <field.SearchSelect label="Method" {...method} />}
        </form.AppField>
        <form.AppField name="grinderId">
          {(field) => <field.SearchSelect label="Grinder" {...grinder} />}
        </form.AppField>
        <form.AppField name="brewingDeviceId">
          {(field) => (
            <>
              <field.SearchSelect label="Brewing Device" {...brewingDevice} />
              <form.Subscribe selector={(state) => state.values.coffeeId}>
                {(coffeeId) => (
                  <DeviceDialedInReference
                    coffeeId={coffeeId}
                    brewingMethod="aeropress"
                    brewingDeviceId={field.state.value}
                  />
                )}
              </form.Subscribe>
            </>
          )}
        </form.AppField>
        <form.AppField name="roastDate" validators={roastDateNotAfter()}>
          {(field) => <field.DatePicker label="Roast Date" />}
        </form.AppField>
        <form.AppField name="dose">
          {(field) => (
            <field.TextField
              label="Dose (g)"
              type="number"
              step="any"
              inputMode="decimal"
            />
          )}
        </form.AppField>
        <form.AppField name="water">
          {(field) => (
            <field.TextField
              label="Water (g)"
              type="number"
              step="any"
              inputMode="decimal"
            />
          )}
        </form.AppField>
        <form.AppField name="steepTime">
          {(field) => (
            <MinutesSecondsInput
              label="Steep Time"
              value={field.state.value}
              onChange={(seconds) => field.handleChange(seconds)}
              onBlur={field.handleBlur}
            />
          )}
        </form.AppField>
        <form.AppField name="grindSetting">
          {(field) => (
            <field.TextField
              label="Grind Setting"
              maxLength={NAME_MAX_LENGTH}
            />
          )}
        </form.AppField>
        <form.AppField name="notes">
          {(field) => (
            <field.TextArea
              label="Notes"
              maxLength={NOTES_MAX_LENGTH}
              placeholder="Tasting notes..."
            />
          )}
        </form.AppField>
        <MutationErrorNotices
          error={createBrew.error}
          reset={createBrew.reset}
          form={form}
        />
        <Button
          type="submit"
          disabled={createBrew.isPending || createBrew.isSuccess}
        >
          Log
          <Plus />
        </Button>
      </form>
    </Card>
  )
}
