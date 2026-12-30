import { localDateFromCalendarDate } from '@coffee-companion/api/lib/calendar-date'
import {
  NAME_MAX_LENGTH,
  NOTES_MAX_LENGTH,
} from '@coffee-companion/api/lib/text-limits'
import { insertEspressoShotSchema } from '@coffee-companion/api/db/zod'
import { ESPRESSO_DEVICE_TYPE } from '@coffee-companion/api/lib/espresso'
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { brewsLogLocation } from '@/components/brews/methods'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { roastDateNotAfter } from '@/components/form/roast-date'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useBrewingDeviceSelect } from '@/hooks/use-brewing-device-select'
import { useSearchSelectResource } from '@/hooks/use-search-select-resource'
import { invalidateDeviceDialedInQueries } from '@/hooks/use-device-dialed-in'
import { refreshEspressoShotReads } from '@/hooks/use-espresso-shot-pages'
import { useTRPC } from '@/integrations/trpc/react'
import { submitFormMutation } from '@/lib/form-error'
import type { z } from 'zod'

export const Route = createFileRoute('/_authenticated/espresso/$shotId/edit')({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.espressoShot.getById.queryOptions(params.shotId),
    )
    await context.queryClient.ensureQueryData(
      context.trpc.coffee.getAll.queryOptions(),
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
  component: EditEspressoShot,
})

function EditEspressoShot() {
  const { shotId } = Route.useParams()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const { data: shot } = useSuspenseQuery(
    trpc.espressoShot.getById.queryOptions(shotId),
  )

  const { data: coffees } = useSuspenseQuery(trpc.coffee.getAll.queryOptions())
  const coffee = useSearchSelectResource(coffees)

  const { data: grinders } = useSuspenseQuery(trpc.grinder.list.queryOptions())
  const grinder = useSearchSelectResource(grinders)

  // Espresso shots must be brewed on an Espresso-type device (enforced again
  // server-side in espressoShot.update).
  const brewingDevice = useBrewingDeviceSelect(ESPRESSO_DEVICE_TYPE)

  // A save that settles after the user left the form must not pull them
  // back to Brews; it still refreshes the cached reads.
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const updateShot = useMutation(
    trpc.espressoShot.update.mutationOptions({
      onSuccess: async () => {
        // First, so a form reopened while the history refreshes loads the
        // saved shot.
        void queryClient.invalidateQueries(
          trpc.espressoShot.getById.queryOptions(shotId),
        )
        // An in-flight page or prefill lookup would write its pre-edit
        // snapshot back after the invalidation.
        await refreshEspressoShotReads(queryClient, trpc)
        invalidateDeviceDialedInQueries(queryClient, trpc)
        if (mounted.current) navigate(brewsLogLocation('espresso'))
      },
    }),
  )

  const defaultShot: z.input<typeof insertEspressoShotSchema> = {
    coffeeId: shot.coffeeId,
    // Blank on a Sealed shot: its equipment is withheld along with the rest.
    grinderId: shot.grinderId ?? '',
    brewingDeviceId: shot.brewingDeviceId ?? '',
    roastDate: shot.roastDate,
    dose: shot.dose ?? '',
    yield: shot.yield ?? '',
    time: shot.time,
    grindSetting: shot.grindSetting ?? '',
    notes: shot.notes,
  }

  const form = useAppForm({
    defaultValues: defaultShot,
    validators: {
      onChange: insertEspressoShotSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(form, updateShot.mutateAsync, {
        ...value,
        id: shotId,
      })
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Edit Espresso Shot</H1>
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
          validators={roastDateNotAfter(shot.brewedOn)}
        >
          {(field) => (
            <field.DatePicker
              label="Roast Date"
              latest={localDateFromCalendarDate(shot.brewedOn)}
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
        <form.AppField name="yield">
          {(field) => (
            <field.TextField
              label="Yield (g)"
              type="number"
              step="any"
              inputMode="decimal"
            />
          )}
        </form.AppField>
        <form.AppField name="time">
          {(field) => (
            <field.TextField
              label="Time (s)"
              type="number"
              inputMode="numeric"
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
          error={updateShot.error}
          reset={updateShot.reset}
          form={form}
        />
        <Button type="submit" disabled={updateShot.isPending}>
          Save
          <Check />
        </Button>
      </form>
    </Card>
  )
}
