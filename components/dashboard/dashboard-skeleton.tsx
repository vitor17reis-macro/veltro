"use client"

import React from "react"

export function DashboardSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-8 h-44 rounded-xl bg-zinc-900/60 border border-zinc-800/80" />
        <div className="col-span-12 lg:col-span-4 h-44 rounded-xl bg-zinc-900/60 border border-zinc-800/80" />
      </div>
      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 lg:col-span-7 h-72 rounded-xl bg-zinc-900/60 border border-zinc-800/80" />
        <div className="col-span-12 lg:col-span-5 h-72 rounded-xl bg-zinc-900/60 border border-zinc-800/80" />
      </div>
    </div>
  )
}
