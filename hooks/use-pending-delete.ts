"use client"

import { useRef, useState, useCallback } from "react"

/**
 * Padrão de eliminação com "Desfazer" (undo, 5s por defeito).
 * O item desaparece logo do ecrã (via isPending), mas a eliminação
 * real só é executada (commit) depois do prazo, a menos que undoDelete
 * seja chamado entretanto.
 */
export function usePendingDelete(delayMs: number = 5000) {
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set())
  const timeouts = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const scheduleDelete = useCallback((id: string, commit: () => void) => {
    setPendingIds(prev => new Set(prev).add(id))
    const t = setTimeout(() => {
      timeouts.current.delete(id)
      setPendingIds(prev => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
      commit()
    }, delayMs)
    timeouts.current.set(id, t)
  }, [delayMs])

  const undoDelete = useCallback((id: string) => {
    const t = timeouts.current.get(id)
    if (t) {
      clearTimeout(t)
      timeouts.current.delete(id)
    }
    setPendingIds(prev => {
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [])

  const isPending = useCallback((id: string) => pendingIds.has(id), [pendingIds])

  return { scheduleDelete, undoDelete, isPending }
}
