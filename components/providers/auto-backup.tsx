"use client"

import { useEffect, useRef } from "react"

const BACKUP_INTERVAL = 2 * 60 * 60 * 1000 // 2 hours
const LAST_BACKUP_KEY = "cashboard-last-backup"

export function AutoBackup() {
  const hasRun = useRef(false)

  useEffect(() => {
    if (hasRun.current) return
    hasRun.current = true

    const doBackup = async () => {
      try {
        const res = await fetch("/api/backup", { method: "POST" })
        const data = await res.json()
        if (data.success) {
          localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString())
          console.info(`[CashBoard] Backup automático: ${data.filename}`)
        }
      } catch {
        // Silent fail - backup is best effort
      }
    }

    // Check if we need a backup
    const lastBackup = localStorage.getItem(LAST_BACKUP_KEY)
    const shouldBackup = !lastBackup || 
      (Date.now() - new Date(lastBackup).getTime()) > BACKUP_INTERVAL

    if (shouldBackup) {
      // Delay 5s after app loads to not slow down initial render
      setTimeout(doBackup, 5000)
    }
  }, [])

  return null
}
