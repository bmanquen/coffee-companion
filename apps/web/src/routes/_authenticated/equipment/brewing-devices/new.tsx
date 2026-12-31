import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { insertBrewingDeviceSchema } from '@coffee-companion/api/db/zod'
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { SETUP_RETURN } from '@/components/brews/brew-setup'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useSearchSelectResource } from '@/hooks/use-search-select-resource'
import { useMounted } from '@/hooks/use-mounted'
import { useTRPC } from '@/integrations/trpc/react'
import { submitFormMutation } from '@/lib/form-error'
import type { InsertBrewingDevice } from '@coffee-companion/api/db/zod'

const deviceMutationFields = { CONFLICT: 'name' } as const

export const Route = createFileRoute(
  '/_authenticated/equipment/brewing-devices/new',
)({
  validateSearch: (
    search: Record<string, unknown>,
  ): { from?: typeof SETUP_RETURN; type?: string } => ({
    ...(search.from === SETUP_RETURN ? { from: SETUP_RETURN } : {}),
    ...(typeof search.type === 'string' ? { type: search.type } : {}),
  }),
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(
      context.trpc.brewingDeviceType.list.queryOptions(),
    )
  },
  component: NewBrewingDevice,
})

function NewBrewingDevice() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const search = Route.useSearch()
  const mounted = useMounted()

  const { data: types } = useSuspenseQuery(
    trpc.brewingDeviceType.list.queryOptions(),
  )
  const createType = useMutation(
    trpc.brewingDeviceType.create.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(
          trpc.brewingDeviceType.list.queryOptions(),
        )
      },
    }),
  )
  const type = useSearchSelectResource(types, (name) =>
    createType.mutateAsync({ name }),
  )

  const createDevice = useMutation(
    trpc.brewingDevice.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.cancelQueries(trpc.brewingDevice.list.queryFilter())
        await queryClient.refetchQueries(trpc.brewingDevice.list.queryFilter())
        if (!mounted.current) return
        if (search.from && router.history.canGoBack()) router.history.back()
        else navigate({ to: '/equipment' })
      },
    }),
  )

  const defaultDevice: InsertBrewingDevice = {
    name: '',
    brand: '',
    typeId: types.find((each) => each.name === search.type)?.id ?? '',
  }

  const form = useAppForm({
    defaultValues: defaultDevice,
    validators: {
      onChange: insertBrewingDeviceSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(
        form,
        createDevice.mutateAsync,
        value,
        deviceMutationFields,
      )
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Add Brewing Device</H1>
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
        <form.AppField name="typeId">
          {(field) => <field.SearchSelect label="Type" {...type} />}
        </form.AppField>
        <MutationErrorNotices
          error={createDevice.error}
          reset={createDevice.reset}
          form={form}
          fieldByCode={deviceMutationFields}
        />
        <Button type="submit" disabled={createDevice.isPending}>
          Add
          <Plus />
        </Button>
      </form>
    </Card>
  )
}
