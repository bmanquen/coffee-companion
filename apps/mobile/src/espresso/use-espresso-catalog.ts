import { useCallback, useMemo, useState } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiErrorMessage } from '../api-error'
import { BREW_COFFEE_IDS_QUERY_KEY } from '../brew-filters/copy'
import { NO_BREW_FILTERS } from '../brew-filters/types'
import {
  ERROR_LOAD_FAILED,
  ERROR_LOAD_MORE_FAILED,
  ERROR_SAVE_FAILED,
} from './copy'
import type { EspressoShotCursor } from '@coffee-companion/api/lib/espresso'
import type { BrewFilters } from '../brew-filters/types'
import type {
  EspressoApi,
  EspressoCatalog,
  ShotCreate,
  ShotPage,
} from './types'

export const ESPRESSO_EQUIPMENT_QUERY_KEY = 'espresso-equipment'
export const ESPRESSO_SHOTS_QUERY_KEY = 'espresso-shots'
// Keyed by user, then Coffee, so a save can drop every prefill of its user.
const ESPRESSO_PREFILL_QUERY_KEY = 'espresso-prefill'

export function useEspressoCatalog(api: EspressoApi, userId: string) {
  const queryClient = useQueryClient()
  const [saveError, setSaveError] = useState<string | null>(null)
  // The error a Load more ended with. A later refresh keeps the query's error
  // until it settles but clears the fetch direction, so only the error itself
  // tells that it came from a next page.
  const [nextPageError, setNextPageError] = useState<unknown>(null)
  const [filters, setFilters] = useState<BrewFilters>(NO_BREW_FILTERS)

  const equipment = useQuery({
    queryKey: [ESPRESSO_EQUIPMENT_QUERY_KEY, userId],
    queryFn: () => api.load(),
  })
  const shotsOptions = useMemo(
    () => ({
      queryKey: [ESPRESSO_SHOTS_QUERY_KEY, userId, filters],
      // Reading signal is also what tells TanStack a cancelled refresh must
      // not go on to its older pages.
      queryFn: ({
        pageParam,
        signal,
      }: {
        pageParam: EspressoShotCursor | undefined
        signal: AbortSignal
      }) => api.listShots(pageParam, signal, filters),
      initialPageParam: undefined,
      getNextPageParam: (lastPage: ShotPage) =>
        lastPage.nextCursor ?? undefined,
    }),
    [api, userId, filters],
  )
  const shots = useInfiniteQuery(shotsOptions)

  const items = useMemo(
    () => shots.data?.pages.flatMap((page) => page.items) ?? [],
    [shots.data],
  )

  const catalog: EspressoCatalog | null = equipment.data
    ? { ...equipment.data, shots: items }
    : null

  // A next page whose retry paused in the background is still the page Load
  // more asked for, so the footer stays busy; isFetchingNextPage only counts
  // one on the wire.
  const pagingForward =
    shots.fetchStatus !== 'idle' &&
    queryClient.getQueryState(shotsOptions.queryKey)?.fetchMeta?.fetchMore
      ?.direction === 'forward'
  // A history read that is out, or whose retry paused in the background, is
  // not an empty history, and a paused one is still the read a Retry or Load
  // more would join.
  const historyReading = shots.fetchStatus !== 'idle' && !pagingForward
  const loading =
    equipment.isPending ||
    (items.length === 0 &&
      (shots.isPending || shots.fetchStatus === 'paused' || historyReading))

  const equipmentFailed = equipment.isError && !equipment.data
  const historyFailed =
    shots.isError &&
    !shots.isFetchNextPageError &&
    shots.error !== nextPageError
  const loadError = equipmentFailed
    ? apiErrorMessage(equipment.error, ERROR_LOAD_FAILED)
    : historyFailed
      ? apiErrorMessage(shots.error, ERROR_LOAD_FAILED)
      : null

  const loadMoreError = shots.isFetchNextPageError
    ? apiErrorMessage(shots.error, ERROR_LOAD_MORE_FAILED)
    : null

  // Retry stays available while any failed request is not already running
  // again; each one retries on its own.
  const equipmentRetryable = equipmentFailed && equipment.fetchStatus === 'idle'
  const historyRetryable = historyFailed && !historyReading
  const retrying =
    (equipmentFailed || historyFailed) &&
    !equipmentRetryable &&
    !historyRetryable

  // Reads the first page again through the history query itself, so a focus
  // or reconnect refetch joins it instead of racing it. Success makes that
  // page the whole history (the saved shot shows without waiting on older
  // pages); failure keeps the loaded rows, holds paging for Retry, and marks
  // the history stale so a reconnect recovers it too.
  const refreshFirstPage = useCallback(async () => {
    // A read begun before the save must not stand in for this one.
    await queryClient.cancelQueries({ queryKey: shotsOptions.queryKey })
    try {
      await queryClient.infiniteQuery({
        ...shotsOptions,
        pages: 1,
        staleTime: 0,
      })
    } catch {
      await queryClient.invalidateQueries({
        queryKey: shotsOptions.queryKey,
        refetchType: 'none',
      })
    }
  }, [queryClient, shotsOptions])

  const reload = useCallback(() => {
    if (equipmentRetryable) void equipment.refetch()
    if (historyRetryable) void refreshFirstPage()
  }, [equipment, equipmentRetryable, historyRetryable, refreshFirstPage])

  const loadMore = useCallback(() => {
    // Read the query as it is now, not as this render saw it: an end-reached
    // event can arrive after a refresh failed and before that renders.
    const state = queryClient.getQueryState(shotsOptions.queryKey)
    // After a failed refresh the cached pages are stale; paging on from them
    // would hide its Retry. A failed next page keeps its own footer retry.
    const failedRefresh =
      state?.status === 'error' &&
      state.fetchMeta?.fetchMore?.direction !== 'forward'
    if (
      !state ||
      state.fetchStatus !== 'idle' ||
      failedRefresh ||
      !shots.hasNextPage
    ) {
      return
    }
    void shots.fetchNextPage({ cancelRefetch: false }).then((next) => {
      if (next.isFetchNextPageError) setNextPageError(next.error)
    })
  }, [queryClient, shots, shotsOptions.queryKey])

  const createShot = useMutation({
    mutationFn: (input: ShotCreate) => api.create(input),
  })

  const save = useCallback(
    (
      input: ShotCreate,
      onSuccess?: () => void,
      onError?: (error: unknown) => void,
    ) => {
      if (createShot.isPending) return
      setSaveError(null)
      createShot.mutate(input, {
        onSuccess: () => {
          // fetchQuery would otherwise hand the next form a prefill read before this shot
          queryClient.removeQueries({
            queryKey: [ESPRESSO_PREFILL_QUERY_KEY, userId],
          })
          onSuccess?.()
          void queryClient.invalidateQueries({
            queryKey: [BREW_COFFEE_IDS_QUERY_KEY, userId],
          })
          void queryClient.invalidateQueries({
            queryKey: [ESPRESSO_SHOTS_QUERY_KEY, userId],
            refetchType: 'none',
          })
          void refreshFirstPage()
        },
        onError: (error) => {
          // The save may have committed, so a lookup begun before it is stale.
          queryClient.removeQueries({
            queryKey: [ESPRESSO_PREFILL_QUERY_KEY, userId],
          })
          setSaveError(apiErrorMessage(error, ERROR_SAVE_FAILED))
          onError?.(error)
        },
      })
    },
    [createShot, queryClient, refreshFirstPage, userId],
  )

  const loadPrefill = useCallback(
    (coffeeId: string) =>
      queryClient.fetchQuery({
        queryKey: [ESPRESSO_PREFILL_QUERY_KEY, userId, coffeeId],
        queryFn: () => api.loadPrefill(coffeeId),
        staleTime: 0,
      }),
    [api, queryClient, userId],
  )

  const clearSaveError = useCallback(() => {
    setSaveError(null)
  }, [])

  return {
    catalog,
    // History stays readable when only the equipment request fails.
    shots: shots.data ? items : null,
    // Not after a failed refresh: loadMore waits for the history Retry then.
    hasMore: shots.hasNextPage && !shots.isRefetchError,
    refreshing: historyReading && !shots.isPending,
    loading,
    catalogLoading: equipment.isPending,
    equipment,
    loadingMore: pagingForward,
    loadMoreError,
    loadError,
    retrying,
    busy: createShot.isPending,
    saveError,
    reload,
    loadMore,
    loadPrefill,
    save,
    clearSaveError,
    filters,
    setFilters,
  }
}
