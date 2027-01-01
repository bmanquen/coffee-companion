import {
  columnFilteringFeature,
  createColumnHelper,
  flexRender,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
} from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { Fragment } from 'react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'
import type {
  Cell,
  CellData,
  Column,
  Row,
  RowData,
  TableFeatures,
  Table as TanstackTable,
} from '@tanstack/react-table'

// Every table registers the same features. TanStack Table v9 types are
// invariant in their feature set, so one set lets DataTable and the shared
// columns type-check against every table. The sort fns are the ones v8's
// 'auto' sorting picked from.
export const appFeatures = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
})
export type AppFeatures = typeof appFeatures

// Tables differ only in the row models they register, as in v8: a table
// without a paginated row model shows every row.
export function withRowModels(
  rowModels: Pick<
    TableFeatures,
    | 'expandedRowModel'
    | 'filteredRowModel'
    | 'paginatedRowModel'
    | 'sortedRowModel'
  >,
): AppFeatures {
  return { ...appFeatures, ...rowModels }
}

// Controls how each column renders in the card layout (< lg: phones + tablets).
// A card is split into an always-visible summary and a detail region revealed
// on expand (see DataCard). Columns with no meta become a labeled detail row.
declare module '@tanstack/react-table' {
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    // Render this column as the card's heading (no label).
    cardTitle?: boolean
    // Render this column's value without a label, in the card's top-right
    // (e.g. an actions column, or an expand chevron).
    cardHideLabel?: boolean
    // Render this column's value in the always-visible summary line (the
    // minimal, pre-expand info). Everything else is detail, hidden until expand.
    cardSummary?: boolean
    // Render this column as its own full-width row in the detail region, with
    // the label above the value (e.g. long free-text notes).
    cardFullWidth?: boolean
    // Omit this column from the card layout entirely.
    cardHidden?: boolean
    cardActions?: boolean
    numeric?: boolean
  }
}

// The chevron expander column for an expandable DataTable — pairs with
// renderSubComponent. Generic across entities (brews, coffees): the desktop
// table shows this column; the mobile card renders its own toggle (hence
// cardHidden).
export function expanderColumn<T extends RowData>() {
  return createColumnHelper<AppFeatures, T>().display({
    id: 'expander',
    header: '',
    cell: ({ row }) =>
      row.getCanExpand() ? (
        <ChevronDown
          className={cn(
            'h-4 w-4 text-muted-foreground transition-transform',
            row.getIsExpanded() && 'rotate-180',
          )}
        />
      ) : null,
    meta: { cardHidden: true },
  })
}

// Control columns — the dialed-in toggle, row actions, the expander — hold one
// small fixed thing. Left alone the table's auto layout gives them an equal
// share of the width; w-px plus nowrap shrinks them to their content and hands
// the rest back to the data.
function isControlColumn<T extends RowData>(
  column: Column<AppFeatures, T, unknown>,
): boolean {
  return column.accessorFn == null
}

const controlColumnClass = 'w-px whitespace-nowrap'

function columnCellClass<T extends RowData>(
  column: Column<AppFeatures, T, unknown>,
) {
  if (isControlColumn(column)) return controlColumnClass
  if (column.columnDef.meta?.numeric) return 'text-right tabular-nums'
  return undefined
}

function isMissing<T extends RowData>(cell: Cell<AppFeatures, T, unknown>) {
  return cell.column.accessorFn != null && !hasValue(cell.getValue())
}

function TableValue<T extends RowData>({
  cell,
}: {
  cell: Cell<AppFeatures, T, unknown>
}) {
  'use no memo'
  if (isMissing(cell)) {
    return <span className="text-muted-foreground">—</span>
  }
  const content = flexRender(cell.column.columnDef.cell, cell.getContext())
  if (isControlColumn(cell.column) || cell.column.columnDef.meta?.numeric) {
    return content
  }
  const value = cell.getValue()
  return (
    <div
      className="line-clamp-2 min-w-16 whitespace-normal wrap-anywhere"
      title={typeof value === 'string' ? value : undefined}
    >
      {content}
    </div>
  )
}

// The card layout has no header row, so derive a label from the column's
// header when it's a plain string, falling back to the column id.
function cardLabel<T extends RowData>(
  column: Column<AppFeatures, T, unknown>,
): string {
  const header = column.columnDef.header
  return typeof header === 'string' ? header : column.id
}

function hasValue(value: unknown): boolean {
  return value != null && value !== false && value !== ''
}

// A stack of label/value rows for a card's expanded detail region — one field
// per row, with labels aligned in a fixed-width column so values line up.
function CardRows<T extends RowData>({
  cells,
  className,
}: {
  cells: Array<Cell<AppFeatures, T, unknown>>
  className?: string
}) {
  'use no memo'
  return (
    <dl className={cn('flex flex-col gap-1.5 text-sm', className)}>
      {cells.map((cell) => (
        <div key={cell.id} className="flex gap-3">
          <dt className="w-32 shrink-0 text-muted-foreground">
            {cardLabel(cell.column)}
          </dt>
          <dd className="text-foreground">
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </dd>
        </div>
      ))}
    </dl>
  )
}

// One record rendered as a card in the mobile layout. Splits cells into a
// heading (cardTitle), a compact always-visible summary line (cardSummary),
// top-right actions (cardHideLabel), and a detail region — the remaining
// labeled cells, full-width cells, and renderSubComponent — revealed on expand.
// When a record has no detail (e.g. equipment), the card is flat: no chevron,
// not tappable. Otherwise tapping the card toggles its detail; action buttons
// stop the tap so they don't also expand it.
function DataCard<T extends RowData>({
  row,
  renderSubComponent,
  replaceRow,
  renderSubtitle,
  className,
}: {
  row: Row<AppFeatures, T>
  renderSubComponent?: (row: Row<AppFeatures, T>) => ReactNode
  replaceRow?: (row: Row<AppFeatures, T>) => ReactNode | null
  renderSubtitle?: (row: Row<AppFeatures, T>) => ReactNode
  className?: string
}) {
  'use no memo'
  const cells = row.getAllCells().filter((cell) => !isMissing(cell))
  const titleCells = cells.filter(
    (cell) => cell.column.columnDef.meta?.cardTitle,
  )
  const summaryCells = cells.filter(
    (cell) => cell.column.columnDef.meta?.cardSummary,
  )
  const fullWidthCells = cells.filter(
    (cell) => cell.column.columnDef.meta?.cardFullWidth,
  )
  const detailCells = cells.filter((cell) => {
    const meta = cell.column.columnDef.meta
    return (
      !meta?.cardTitle &&
      !meta?.cardSummary &&
      !meta?.cardHideLabel &&
      !meta?.cardActions &&
      !meta?.cardFullWidth &&
      !meta?.cardHidden
    )
  })

  const replacement = replaceRow?.(row) ?? null
  const subtitle = renderSubtitle?.(row)

  const hasDetail =
    detailCells.length > 0 ||
    fullWidthCells.length > 0 ||
    renderSubComponent != null
  // A row the table refuses to expand (a Sealed Brew has nothing to reveal) is
  // not clickable and carries no affordance saying otherwise.
  const expandable =
    replacement == null &&
    hasDetail &&
    (renderSubComponent == null || row.getCanExpand())
  const isExpanded = expandable && row.getIsExpanded()

  const headerControls = cells.filter((cell) => {
    const meta = cell.column.columnDef.meta
    return meta?.cardHideLabel || (meta?.cardActions && !expandable)
  })
  const footerActions = cells.filter(
    (cell) => expandable && cell.column.columnDef.meta?.cardActions,
  )

  return (
    <div
      className={cn(
        'rounded-lg border bg-card p-4',
        expandable && 'cursor-pointer',
        className,
      )}
      onClick={
        expandable
          ? () => {
              if (window.getSelection()?.isCollapsed === false) return
              row.toggleExpanded()
            }
          : undefined
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-[min(4em,100%)] flex-1 basis-[min-content] flex-col gap-1 @max-3xs:basis-auto">
          {titleCells.length > 0 && (
            <div
              className={cn(
                'font-medium break-words',
                expandable && !isExpanded && 'line-clamp-2',
              )}
            >
              {titleCells.map((cell, index) => (
                <Fragment key={cell.id}>
                  {index > 0 && ' '}
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </Fragment>
              ))}
            </div>
          )}
          {subtitle ? (
            <p
              className={cn(
                'text-sm break-words text-muted-foreground',
                expandable && !isExpanded && 'line-clamp-1',
              )}
            >
              {subtitle}
            </p>
          ) : null}
          {replacement}
        </div>
        <div className="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1">
          {replacement == null && headerControls.length > 0 && (
            <div
              className="flex items-center gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {headerControls.map((cell) => (
                <Fragment key={cell.id}>
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </Fragment>
              ))}
            </div>
          )}
          {expandable && (
            <button
              type="button"
              aria-label="Details"
              aria-expanded={isExpanded}
              onClick={(e) => {
                e.stopPropagation()
                row.toggleExpanded()
              }}
              className="flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <ChevronDown
                aria-hidden
                className={cn(
                  'h-4 w-4 text-muted-foreground transition-transform duration-200',
                  isExpanded && 'rotate-180',
                )}
              />
            </button>
          )}
        </div>
      </div>
      {replacement == null && summaryCells.length > 0 && (
        <dl className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-x-4 gap-y-2 text-sm">
          {summaryCells.map((cell) => (
            <div key={cell.id} className="flex min-w-0 flex-col leading-tight">
              <dt className="text-xs text-muted-foreground">
                {cardLabel(cell.column)}
              </dt>
              <dd
                className={cn(
                  'text-foreground wrap-anywhere',
                  cell.column.columnDef.meta?.numeric && 'tabular-nums',
                )}
              >
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {expandable && (
        // Grid-rows 1fr↔0fr animates the detail's height without measuring it.
        <div
          className={cn(
            'grid transition-all duration-200 ease-out',
            isExpanded
              ? 'grid-rows-[1fr] opacity-100'
              : 'grid-rows-[0fr] opacity-0',
          )}
          inert={!isExpanded}
        >
          <div className="-m-1 min-h-0 overflow-hidden p-1">
            <div
              className="mt-3 cursor-text border-t pt-3"
              onClick={(e) => e.stopPropagation()}
            >
              {detailCells.length > 0 && <CardRows cells={detailCells} />}
              {fullWidthCells.length > 0 && (
                <dl className={cn(detailCells.length > 0 && 'mt-2')}>
                  {fullWidthCells.map((cell) => (
                    <div key={cell.id} className="pb-1 text-sm">
                      <dt className="text-muted-foreground">
                        {cardLabel(cell.column)}
                      </dt>
                      <dd className="whitespace-pre-wrap break-words">
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {renderSubComponent && (
                <div
                  className={cn(
                    (detailCells.length > 0 || fullWidthCells.length > 0) &&
                      'mt-2',
                  )}
                >
                  {renderSubComponent(row)}
                </div>
              )}
              {footerActions.length > 0 && (
                <div className="mt-3 flex justify-end gap-1 border-t pt-3">
                  {footerActions.map((cell) => (
                    <Fragment key={cell.id}>
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </Fragment>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

interface DataTableProps<T extends RowData> {
  table: TanstackTable<AppFeatures, T>
  // When provided, rows become clickable to toggle an expanded detail row
  // rendered by this function. Requires the table to enable row expansion
  // (expandedRowModel + getRowCanExpand).
  renderSubComponent?: (row: Row<AppFeatures, T>) => ReactNode
  // When it returns a node, the row's cells are replaced by that node spanning
  // every column but the row's title — for a row whose data is unavailable
  // rather than absent. Such a row is not clickable and cannot expand.
  replaceRow?: (row: Row<AppFeatures, T>) => ReactNode | null
  // When true, renders pagination controls and pads the current page with
  // blank rows so the table keeps a constant height that fits a full page.
  // Requires the table to enable pagination (paginatedRowModel).
  paginated?: boolean
  // Extra classes applied per row (desktop <tr>) and per card (mobile), derived
  // from the row's data — e.g. to highlight rows that match some condition.
  rowClassName?: (row: Row<AppFeatures, T>) => string | undefined
  // When provided, Next stays enabled on the last page and calls this instead,
  // for a table whose rows continue past what is loaded.
  loadNextPage?: () => void
  loadingNextPage?: boolean
  renderCardSubtitle?: (row: Row<AppFeatures, T>) => ReactNode
}

export function DataTable<T extends RowData>({
  table,
  renderSubComponent,
  replaceRow,
  paginated,
  rowClassName,
  loadNextPage,
  loadingNextPage = false,
  renderCardSubtitle,
}: DataTableProps<T>) {
  // TanStack Table's instance is a stable, mutable object; React Compiler would
  // otherwise memoize getHeaderGroups()/getRowModel() and never re-derive rows
  // when sorting state changes. Opt this component out of the compiler.
  'use no memo'
  const rows = table.getRowModel().rows
  const colCount = table.getAllColumns().length
  return (
    <>
      {/* Desktop: real table */}
      <div className="hidden lg:block">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sorted = header.column.getIsSorted()
                  return (
                    <TableHead
                      key={header.id}
                      className={cn(
                        canSort && 'cursor-pointer select-none',
                        columnCellClass(header.column),
                      )}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {header.isPlaceholder ? null : (
                        <div
                          className={cn(
                            'flex items-center gap-1',
                            header.column.columnDef.meta?.numeric &&
                              'justify-end',
                          )}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          {canSort && (
                            <span className="h-4 w-4">
                              {sorted === 'asc' ? (
                                <ArrowUp className="h-4 w-4" />
                              ) : sorted === 'desc' ? (
                                <ArrowDown className="h-4 w-4" />
                              ) : (
                                <ArrowUpDown className="h-4 w-4 text-muted-foreground/50" />
                              )}
                            </span>
                          )}
                        </div>
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={colCount}
                  className="h-24 text-center text-muted-foreground"
                >
                  No results.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => {
                const replacement = replaceRow?.(row) ?? null
                const clickable =
                  replacement == null &&
                  renderSubComponent != null &&
                  row.getCanExpand()
                // A replaced row keeps whatever names it — its title cells —
                // and gives the rest of its width to the replacement. The
                // columns before the title still render, empty, so the title
                // stays under its own header instead of sliding left.
                const allCells = row.getAllCells()
                const lastTitle = allCells.reduce(
                  (last, cell, index) =>
                    cell.column.columnDef.meta?.cardTitle ? index : last,
                  -1,
                )
                const leadingCells =
                  replacement == null ? allCells : allCells.slice(0, lastTitle + 1)

                return (
                <Fragment key={row.id}>
                  <TableRow
                    className={cn(
                      clickable && 'cursor-pointer',
                      rowClassName?.(row),
                    )}
                    onClick={clickable ? row.getToggleExpandedHandler() : undefined}
                  >
                    {leadingCells.map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={columnCellClass(cell.column)}
                        // Control cells (actions, dialed-in toggle) stop the
                        // click so activating them doesn't also toggle the
                        // row's expansion — mirrors the mobile card (above).
                        onClick={
                          cell.column.columnDef.meta?.cardHideLabel ||
                          cell.column.columnDef.meta?.cardActions
                            ? (e) => e.stopPropagation()
                            : undefined
                        }
                      >
                        {replacement != null &&
                        !cell.column.columnDef.meta?.cardTitle ? null : (
                          <TableValue cell={cell} />
                        )}
                      </TableCell>
                    ))}
                    {replacement != null && (
                      <TableCell colSpan={allCells.length - leadingCells.length}>
                        {replacement}
                      </TableCell>
                    )}
                  </TableRow>
                  {/* Always rendered so the detail can animate its height open
                      and closed (grid-rows 1fr↔0fr); collapsed it is 0-height
                      and borderless, so it reads as absent. */}
                  {renderSubComponent && replacement == null && (
                    <TableRow className="border-0 hover:bg-transparent">
                      <TableCell
                        colSpan={row.getAllCells().length}
                        className="border-0 p-0"
                      >
                        <div
                          className={cn(
                            'grid transition-all duration-200 ease-out',
                            row.getIsExpanded()
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0',
                          )}
                        >
                          <div className="min-h-0 overflow-hidden">
                            <div className="bg-muted/50 p-4">
                              {renderSubComponent(row)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
      {/* Mobile: one card per row */}
      <div className="flex flex-col gap-3 lg:hidden">
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No results.
          </p>
        ) : (
          rows.map((row) => (
            <DataCard
              key={row.id}
              row={row}
              renderSubComponent={renderSubComponent}
              replaceRow={replaceRow}
              renderSubtitle={renderCardSubtitle}
              className={rowClassName?.(row)}
            />
          ))
        )}
      </div>
      {paginated && (table.getPageCount() > 1 || loadNextPage != null) && (
        <div className="flex items-center justify-between px-2 pt-4">
          <p className="text-sm text-muted-foreground">
            Page {table.store.state.pagination.pageIndex + 1} of{' '}
            {table.getPageCount() || 1}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() =>
                table.getCanNextPage() ? table.nextPage() : loadNextPage?.()
              }
              disabled={
                !table.getCanNextPage() && (!loadNextPage || loadingNextPage)
              }
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
