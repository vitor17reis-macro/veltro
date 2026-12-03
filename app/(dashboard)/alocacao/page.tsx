"use client"
import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function AlocacaoPage() {
  const router = useRouter()
  useEffect(() => { router.replace("/saude") }, [router])
  return null
}
