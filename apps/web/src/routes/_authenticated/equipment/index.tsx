import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import {
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  useTable,
} from '@tanstack/react-table'
import { Link, createFileRoute } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'
import { gearLimitSentence } from '@coffee-companion/api/lib/plan'
import { useState } from 'react'
import { DataTable, withRowModels } from '@/components/data-table'
import { DeleteWithBrewsDialog } from '@/components/delete-with-brews-dialog'
import { EquipmentAddAction } from '@/components/equipment-add-action'
import { H1 } from '@/components/typography/h1'
import { Button } from '@/components/ui/button'
import { PageCard } from '@/components/page-card'
import { Input } from '@/components/ui/input'
import { useTRPC } from '@/integrations/trpc/react'
import { cn } from '@/lib/utils'
import type { CellContext, SortingState } from '@tanstack/react-table'
import type { AppFeatures } from '@/components/data-table'

const features = withRowModels({
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
})

export const Route = createFileRoute('/_authenticated/equipment/')({
  loader: ({ context }) => {
    context.queryClient.ensureQueryData(
      context.trpc.grinder.list.queryOptions(),
    )
    context.queryClient.ensureQueryData(
      context.trpc.brewingDevice.list.queryOptions(),
    )
    context.queryClient.ensureQueryData(context.trpc.plan.current.queryOptions())
  },
  component: EquipmentIndex,
})

const atGearLimit = (limit: number | null, owned: number) =>
  limit !== null && owned >= limit

type Grinder = {
  id: string
  name: string
  brand: string
}

const columnHelper = createColumnHelper<AppFeatures, Grinder>()

function GrinderActionsCell({ row }: CellContext<AppFeatures, Grinder, unknown>) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const deleteGrinder = useMutation(
    trpc.grinder.delete.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.grinder.list.queryOptions())
      },
    }),
  )

  const grinder = row.original

  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        to="/equipment/grinders/$grinderId/edit"
        params={{ grinderId: grinder.id }}
      >
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Edit grinder"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </Link>
      <DeleteWithBrewsDialog
        noun="grinder"
        name={grinder.name}
        brewCountOptions={trpc.grinder.brewCount.queryOptions(grinder.id)}
        onDelete={() => deleteGrinder.mutate(grinder.id)}
        isPending={deleteGrinder.isPending}
      />
    </div>
  )
}

const columns = columnHelper.columns([
  // Card layout: Brand + Name make up the card title (see cardTitle); no body.
  columnHelper.accessor('brand', {
    header: 'Brand',
    meta: { cardTitle: true },
  }),
  columnHelper.accessor('name', {
    header: 'Name',
    meta: { cardTitle: true },
  }),
  columnHelper.display({
    id: 'actions',
    header: '',
    cell: GrinderActionsCell,
    enableSorting: false,
    meta: { cardHideLabel: true },
  }),
])

type BrewingDevice = {
  id: string
  name: string
  brand: string
  type: { name: string }
}

const deviceColumnHelper = createColumnHelper<AppFeatures, BrewingDevice>()

function DeviceActionsCell({ row }: CellContext<AppFeatures, BrewingDevice, unknown>) {
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const deleteDevice = useMutation(
    trpc.brewingDevice.delete.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(trpc.brewingDevice.list.queryOptions())
      },
    }),
  )

  const device = row.original

  return (
    <div className="flex items-center justify-end gap-1">
      <Link
        to="/equipment/brewing-devices/$deviceId/edit"
        params={{ deviceId: device.id }}
      >
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label="Edit brewing device"
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </Link>
      <DeleteWithBrewsDialog
        noun="brewing device"
        name={device.name}
        brewCountOptions={trpc.brewingDevice.brewCount.queryOptions(device.id)}
        onDelete={() => deleteDevice.mutate(device.id)}
        isPending={deleteDevice.isPending}
      />
    </div>
  )
}

const deviceColumns = deviceColumnHelper.columns([
  // Card layout: Brand + Name make up the card title (see cardTitle); Type shows
  // in the summary line. Equipment cards are flat — no expander (see grilling).
  deviceColumnHelper.accessor('brand', {
    header: 'Brand',
    meta: { cardTitle: true },
  }),
  deviceColumnHelper.accessor('name', {
    header: 'Name',
    meta: { cardTitle: true },
  }),
  deviceColumnHelper.accessor('type.name', {
    header: 'Type',
    meta: { cardSummary: true },
  }),
  deviceColumnHelper.display({
    id: 'actions',
    header: '',
    cell: DeviceActionsCell,
    enableSorting: false,
    meta: { cardHideLabel: true },
  }),
])

function GrindersSection() {
  'use no memo'
  const trpc = useTRPC()
  const { data: grinders } = useSuspenseQuery(trpc.grinder.list.queryOptions())
  const { data: allowance } = useSuspenseQuery(
    trpc.plan.current.queryOptions(),
  )

  const [sorting, setSorting] = useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = useState('')

  const table = useTable({
    features,
    data: grinders,
    columns,
    state: { sorting, globalFilter },
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
  })

  const limitNote = atGearLimit(allowance.limits.grinders, grinders.length)
    ? gearLimitSentence(allowance.plan, 'grinders')
    : null

  return (
    <PageCard>
      <div
        className={cn(
          'flex justify-between items-center w-full',
          limitNote
            ? '@max-3xs:flex-wrap @max-3xs:gap-3'
            : 'flex-wrap gap-y-3 @max-3xs:gap-3',
        )}
      >
        <h2
          className={cn(
            'text-lg font-semibold',
            !limitNote && 'grow basis-[min-content]',
          )}
        >
          Grinders
        </h2>
        <EquipmentAddAction
          to="/equipment/grinders/new"
          label="Add Grinder"
          limitNote={limitNote}
        />
      </div>
      {grinders.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No grinders yet.{' '}
          <Link to="/equipment/grinders/new" className="underline">
            Add your first grinder
          </Link>
          .
        </p>
      ) : (
        <>
          <Input
            placeholder="Filter grinders..."
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="w-full"
          />
          <DataTable table={table} paginated />
        </>
      )}
    </PageCard>
  )
}

function BrewingDevicesSection() {
  'use no memo'
  const trpc = useTRPC()
  const { data: devices } = useSuspenseQuery(
    trpc.brewingDevice.list.queryOptions(),
  )
  const { data: allowance } = useSuspenseQuery(
    trpc.plan.current.queryOptions(),
  )

  const [sorting, setSorting] = useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = useState('')

  const table = useTable({
    features,
    data: devices,
    columns: deviceColumns,
    state: { sorting, globalFilter },
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
  })

  const limitNote = atGearLimit(allowance.limits.brewingDevices, devices.length)
    ? gearLimitSentence(allowance.plan, 'brewingDevices')
    : null

  return (
    <PageCard>
      <div
        className={cn(
          'flex justify-between items-center w-full',
          limitNote
            ? '@max-3xs:flex-wrap @max-3xs:gap-3'
            : 'flex-wrap gap-y-3 @max-3xs:gap-3',
        )}
      >
        <h2
          className={cn(
            'text-lg font-semibold',
            !limitNote && 'grow basis-[min-content]',
          )}
        >
          Brewing Devices
        </h2>
        <EquipmentAddAction
          to="/equipment/brewing-devices/new"
          label="Add Brewing Device"
          limitNote={limitNote}
        />
      </div>
      {devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No brewing devices yet.{' '}
          <Link to="/equipment/brewing-devices/new" className="underline">
            Add your first brewing device
          </Link>
          .
        </p>
      ) : (
        <>
          <Input
            placeholder="Filter brewing devices..."
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            className="w-full"
          />
          <DataTable table={table} paginated />
        </>
      )}
    </PageCard>
  )
}

type EquipmentType = 'grinders' | 'brewing-devices'

const equipmentTypes: Array<{ value: EquipmentType; label: string }> = [
  { value: 'grinders', label: 'Grinders' },
  { value: 'brewing-devices', label: 'Brewing Devices' },
]

function EquipmentIndex() {
  const [selectedType, setSelectedType] = useState<EquipmentType>('grinders')

  return (
    <div className="flex flex-col items-center w-full max-w-4xl mx-auto gap-8">
      <H1 className="w-full">Equipment</H1>
      <div className="flex flex-col w-full">
        <div className="flex flex-wrap gap-1 pl-3 -mb-px" role="tablist">
          {equipmentTypes.map((type) => {
            const isActive = selectedType === type.value
            return (
              <button
                key={type.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedType(type.value)}
                className={cn(
                  'relative rounded-t-lg border px-4 py-2 text-sm font-medium transition-colors @max-3xs:rounded-lg',
                  isActive
                    ? 'z-10 border-border border-b-transparent bg-white text-foreground shadow-sm @max-3xs:border-b-border'
                    : 'border-transparent bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                {type.label}
              </button>
            )
          })}
        </div>
        {selectedType === 'grinders' ? (
          <GrindersSection />
        ) : (
          <BrewingDevicesSection />
        )}
      </div>
    </div>
  )
}
