"use client"

import { useCallback, useSyncExternalStore } from "react"

const emptySubscribe = () => () => {}

export function useHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

const STORAGE_CHANGE_EVENT = "cashboard-local-storage"

export function useLocalStorageValue(
  key: string,
  defaultValue: string
): [string, (next: string) => void] {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      const onStorage = (e: StorageEvent) => {
        if (e.key === null || e.key === key) onStoreChange()
      }
      const onCustom = (e: Event) => {
        if ((e as CustomEvent<string>).detail === key) onStoreChange()
      }
      window.addEventListener("storage", onStorage)
      window.addEventListener(STORAGE_CHANGE_EVENT, onCustom)
      return () => {
        window.removeEventListener("storage", onStorage)
        window.removeEventListener(STORAGE_CHANGE_EVENT, onCustom)
      }
    },
    [key]
  )

  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key) ?? defaultValue
      } catch {
        return defaultValue
      }
    },
    () => defaultValue
  )

  const setValue = useCallback(
    (next: string) => {
      try {
        localStorage.setItem(key, next)
      } catch {}
      window.dispatchEvent(new CustomEvent(STORAGE_CHANGE_EVENT, { detail: key }))
    },
    [key]
  )

  return [value, setValue]
}
