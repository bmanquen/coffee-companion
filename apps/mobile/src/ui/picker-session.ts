import { useSyncExternalStore } from 'react'

export type PickerOption = {
  id: string
  name: string
  label?: string
  detail?: string
}

export type PickerSession = {
  label: string
  value: string
  options: Array<PickerOption>
  onChange: (id: string) => void
  onAdd?: (name: string) => Promise<string>
  hidden?: ReadonlySet<string>
  emptyAction?: { label: string; onPress: () => void }
}

type OpenPicker = { key: number; session: PickerSession }

let current: OpenPicker | null = null
let nextKey = 0
const listeners = new Set<() => void>()

function publish(next: OpenPicker | null) {
  current = next
  for (const listener of listeners) listener()
}

export function openPicker(session: PickerSession) {
  nextKey += 1
  publish({ key: nextKey, session })
  return nextKey
}

export function updatePicker(key: number, session: PickerSession) {
  if (current?.key === key) publish({ key, session })
}

export function pickerIsOpen(key?: number) {
  return key === undefined ? current !== null : current?.key === key
}

export function closePicker(key: number) {
  if (current?.key === key) publish(null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useOpenPicker() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  )
}
