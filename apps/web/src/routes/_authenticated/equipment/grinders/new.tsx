import { NAME_MAX_LENGTH } from '@coffee-companion/api/lib/text-limits'
import { insertGrinderSchema } from '@coffee-companion/api/db/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate, useRouter } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { SETUP_RETURN } from '@/components/brews/brew-setup'
import { MutationErrorNotices } from '@/components/form/mutation-error-notices'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAppForm } from '@/hooks/form'
import { useMounted } from '@/hooks/use-mounted'
import { useTRPC } from '@/integrations/trpc/react'
import { submitFormMutation } from '@/lib/form-error'
import type { InsertGrinder } from '@coffee-companion/api/db/zod'

const grinderMutationFields = { CONFLICT: 'name' } as const

export const Route = createFileRoute('/_authenticated/equipment/grinders/new')({
  validateSearch: (
    search: Record<string, unknown>,
  ): { from?: typeof SETUP_RETURN } =>
    search.from === SETUP_RETURN ? { from: SETUP_RETURN } : {},
  component: NewGrinder,
})

function NewGrinder() {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const router = useRouter()
  const search = Route.useSearch()
  const mounted = useMounted()

  const createGrinder = useMutation(
    trpc.grinder.create.mutationOptions({
      onSuccess: async () => {
        await queryClient.cancelQueries(trpc.grinder.list.queryFilter())
        await queryClient.refetchQueries(trpc.grinder.list.queryFilter())
        if (!mounted.current) return
        if (search.from && router.history.canGoBack()) router.history.back()
        else navigate({ to: '/equipment' })
      },
    }),
  )

  const defaultGrinder: InsertGrinder = {
    name: '',
    brand: '',
  }

  const form = useAppForm({
    defaultValues: defaultGrinder,
    validators: {
      onChange: insertGrinderSchema,
    },
    onSubmit: async ({ value }) => {
      await submitFormMutation(
        form,
        createGrinder.mutateAsync,
        value,
        grinderMutationFields,
      )
    },
  })

  return (
    <Card className="flex flex-col items-center w-full max-w-2xl mx-auto p-4">
      <H1 className="text-start w-full max-w-md">Add Grinder</H1>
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
          error={createGrinder.error}
          reset={createGrinder.reset}
          form={form}
          fieldByCode={grinderMutationFields}
        />
        <Button type="submit" disabled={createGrinder.isPending}>
          Add
          <Plus />
        </Button>
      </form>
    </Card>
  )
}
