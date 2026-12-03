import { createElement, type CSSProperties } from "react"
import { getCategoryIcon } from "@/lib/category-icons"

export function CategoryIcon({
  iconId,
  className,
  style,
}: {
  iconId?: string
  className?: string
  style?: CSSProperties
}) {
  return createElement(getCategoryIcon(iconId || "tag"), { className, style })
}
