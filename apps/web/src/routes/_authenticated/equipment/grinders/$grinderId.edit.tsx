import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { insertGrinderSchema } from '@coffee-companion/api/db/zod'
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useTRPC } from '@/integrations/trpc/react'
import { submitFormMutation } from '@/lib/form-error'
import type { InsertGrinder } from '@coffee-companion/api/db/zod'

const grinderMutationFields = { CONFLICT: 'name' } as const

export const Route = createFileRoute(
  '/_authenticated/equipment/grinders/$grinderId/edit',
)({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.grinder.getById.queryOptions(params.grinderId),
    )
  },
  component: EditGrinder,
})

function EditGrinder() {
  const { grinderId } = Route.useParams()
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const { data: grinder } = useSuspenseQuery(
    trpc.grinder.getById.queryOptions(grinderId),
  )

  const updateGrinder = useMutation(
    trpc.grinder.update.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.grinder.list.queryOptions())
        queryClient.invalidateQueries(
          trpc.grinder.getById.queryOptions(grinderId),
        )
        navigate({ to: '/equipment' })
      },
    }),
  )

  const defaultGrinder: InsertGrinder = {
    name: grinder.name,
    brand: grinder.brand,
  }

  const form = useAppForm({
    defaultValues: defaultGrinder,
    validators: {
      onChange: insertGrinderSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(
        form,
        updateGrinder.mutateAsync,
        { ...value, id: grinderId },
        grinderMutationFields,
      )
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Edit Grinder</H1>
      <form
        className="w-full max-w-md flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          form.handleSubmit()
        }}
      >
        <form.AppField name="name">
          {(field) => (
            <field.TextField
              label="Name"
              maxLength={NAME_MAX_LENGTH}
              placeholder="name"
            />
          )}
        </form.AppField>
        <form.AppField name="brand">
          {(field) => (
            <field.TextField
              label="Brand"
              maxLength={NAME_MAX_LENGTH}
              placeholder="brand"
            />
          )}
        </form.AppField>
        <MutationErrorNotices
          error={updateGrinder.error}
          reset={updateGrinder.reset}
          form={form}
          fieldByCode={grinderMutationFields}
        />
        <Button type="submit" disabled={updateGrinder.isPending}>
          Save
          <Check />
        </Button>
      </form>
    </Card>
  )
}
