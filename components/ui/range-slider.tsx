"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

interface RangeSliderProps {
  value: number
  min?: number
  max?: number
  onChange: (value: number) => void
  className?: string
  accentClassName?: string
  formatValue?: (value: number) => string
}

/**
 * Input range nativo com feedback visual ao arrastar: bolha flutuante
 * com o valor atual, posicionada por cima do thumb. O glow/scale do
 * thumb em si é tratado via CSS global (:active) em globals.css.
 */
export function RangeSlider({
  value,
  min = 0,
  max = 100,
  onChange,
  className,
  accentClassName,
  formatValue,
}: RangeSliderProps) {
  const [dragging, setDragging] = useState(false)
  const pct = max > min ? ((value - min) / (max - min)) * 100 : 0
  const label = formatValue ? formatValue(value) : `${value}`

  return (
    <div className="relative pt-6">
      {dragging && (
        <div
          className="absolute -top-0.5 -translate-x-1/2 px-2 py-0.5 rounded-md bg-foreground text-background text-[10px] font-black font-mono shadow-lg pointer-events-none transition-opacity"
          style={{ left: `${pct}%` }}
        >
          {label}
        </div>
      )}
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        onMouseDown={() => setDragging(true)}
        onMouseUp={() => setDragging(false)}
        onTouchStart={() => setDragging(true)}
        onTouchEnd={() => setDragging(false)}
        className={cn("w-full", accentClassName, className)}
      />
    </div>
  )
}
