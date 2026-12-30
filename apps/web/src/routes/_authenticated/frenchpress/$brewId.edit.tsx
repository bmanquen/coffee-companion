import { localDateFromCalendarDate } from '@coffee-companion/api/lib/calendar-date'
import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
} from '@coffee-companion/api/lib/text-limits'
import { insertFrenchpressBrewSchema } from '@coffee-companion/api/db/zod'
import { FRENCH_PRESS_DEVICE_TYPE } from '@coffee-companion/api/lib/frenchpress'
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { brewsLogLocation } from '@/components/brews/methods'
import { MinutesSecondsInput } from '@/components/form/minutes-seconds-input'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { roastDateNotAfter } from '@/components/form/roast-date'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useMounted } from '@/hooks/use-mounted'
import { useBrewingDeviceSelect } from '@/hooks/use-brewing-device-select'
import { useSearchSelectResource } from '@/hooks/use-search-select-resource'
import { invalidateDeviceDialedInQueries } from '@/hooks/use-device-dialed-in'
import { useTRPC } from '@/integrations/trpc/react'
import { submitFormMutation } from '@/lib/form-error'
import type { z } from 'zod'

export const Route = createFileRoute(
  '/_authenticated/frenchpress/$brewId/edit',
)({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.frenchpressBrew.getById.queryOptions(params.brewId),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.coffee.getAll.queryOptions(),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.frenchpressMethod.list.queryOptions(),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.grinder.list.queryOptions(),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.brewingDevice.list.queryOptions(),
    )
  },
  // Another brew's edit is a new form, so a save on this one cannot
  // redirect away from it.
  remountDeps: ({ params }) => params,
  component: EditFrenchpressBrew,
})

function EditFrenchpressBrew() {
  const { brewId } = Route.useParams()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const { data: brew } = useSuspenseQuery(
    trpc.frenchpressBrew.getById.queryOptions(brewId),
  )

  const { data: coffees } = useSuspenseQuery(trpc.coffee.getAll.queryOptions())
  const coffee = useSearchSelectResource(coffees)

  const createMethod = useMutation(
    trpc.frenchpressMethod.create.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(
          trpc.frenchpressMethod.list.queryOptions(),
        )
      },
    }),
  )
  const { data: methods } = useSuspenseQuery(
    trpc.frenchpressMethod.list.queryOptions(),
  )
  const method = useSearchSelectResource(methods, (name) =>
    createMethod.mutateAsync({ name }),
  )

  const { data: grinders } = useSuspenseQuery(trpc.grinder.list.queryOptions())
  const grinder = useSearchSelectResource(grinders)

  // French press brews must be logged on a French Press-type device (enforced
  // again server-side in frenchpressBrew.update).
  const brewingDevice = useBrewingDeviceSelect(FRENCH_PRESS_DEVICE_TYPE)

  // A save that settles after the user left the form must not navigate.
  const mounted = useMounted()

  const updateBrew = useMutation(
    trpc.frenchpressBrew.update.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(
          trpc.frenchpressBrew.getAll.queryOptions(),
        )
        queryClient.invalidateQueries(
          trpc.frenchpressBrew.getById.queryOptions(brewId),
        )
        invalidateDeviceDialedInQueries(queryClient, trpc)
        if (mounted.current) navigate(brewsLogLocation('frenchpress'))
      },
    }),
  )

  const defaultBrew: z.input<typeof insertFrenchpressBrewSchema> = {
    coffeeId: brew.coffeeId,
    methodId: brew.methodId ?? '',
    // Blank on a Sealed Brew: its equipment is withheld along with the rest.
    grinderId: brew.grinderId ?? '',
    brewingDeviceId: brew.brewingDeviceId ?? '',
    roastDate: brew.roastDate,
    dose: brew.dose ?? '',
    water: brew.water ?? '',
    steepTime: brew.steepTime,
    waterTemp: brew.waterTemp,
    grindSetting: brew.grindSetting ?? '',
    notes: brew.notes,
  }

  const form = useAppForm({
    defaultValues: defaultBrew,
    validators: {
      onChange: insertFrenchpressBrewSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(form, updateBrew.mutateAsync, {
        ...value,
        id: brewId,
      })
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Edit French Press Brew</H1>
      <form
        className="w-full max-w-md flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          form.handleSubmit()
        }}
      >
        <form.AppField name="coffeeId">
          {(field) => <field.SearchSelect label="Coffee" {...coffee} />}
        </form.AppField>
        <form.AppField name="methodId">
          {(field) => <field.SearchSelect label="Method" {...method} />}
        </form.AppField>
        <form.AppField name="grinderId">
          {(field) => <field.SearchSelect label="Grinder" {...grinder} />}
        </form.AppField>
        <form.AppField name="brewingDeviceId">
          {(field) => (
            <field.SearchSelect label="Brewing Device" {...brewingDevice} />
          )}
        </form.AppField>
        <form.AppField
          name="roastDate"
          validators={roastDateNotAfter(brew.brewedOn)}
        >
          {(field) => (
            <field.DatePicker
              label="Roast Date"
              latest={localDateFromCalendarDate(brew.brewedOn)}
            />
          )}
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
        <form.AppField name="waterTemp">
          {(field) => <field.TextField label="Water Temp (°C)" type="number" />}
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
          error={updateBrew.error}
          reset={updateBrew.reset}
          form={form}
        />
        <Button type="submit" disabled={updateBrew.isPending}>
          Save
          <Check />
        </Button>
      </form>
    </Card>
  )
}
