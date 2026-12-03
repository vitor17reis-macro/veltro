"use client"

import { createContext, useContext, useEffect, type ReactNode } from "react"
import { useLocalStorageValue } from "@/hooks/use-storage"

const ACCENTS = [
  { id: "emerald", label: "Esmeralda", color: "#10b981" },
  { id: "indigo",  label: "Índigo",    color: "#6366f1" },
  { id: "blue",    label: "Azul",      color: "#3b82f6" },
  { id: "violet",  label: "Violeta",   color: "#8b5cf6" },
  { id: "rose",    label: "Rosa",      color: "#f43f5e" },
  { id: "orange",  label: "Laranja",   color: "#f97316" },
  { id: "amber",   label: "Âmbar",     color: "#f59e0b" },
  { id: "teal",    label: "Ciano",     color: "#14b8a6" },
]

interface AccentContextType {
  accent: string
  setAccent: (id: string) => void
  accents: typeof ACCENTS
}

const AccentContext = createContext<AccentContextType>({
  accent: "emerald",
  setAccent: () => {},
  accents: ACCENTS,
})

function applyAccentToDom(id: string) {
  const found = ACCENTS.find(a => a.id === id) || ACCENTS[0]
  const hex = found.color
  document.documentElement.style.setProperty("--primary", hex)
  document.documentElement.style.setProperty("--sidebar-primary", hex)
  document.documentElement.style.setProperty("--color-primary", hex)
  let styleEl = document.getElementById("cashboard-accent-override")
  if (!styleEl) {
    styleEl = document.createElement("style")
    styleEl.id = "cashboard-accent-override"
    document.head.appendChild(styleEl)
  }
  styleEl.textContent = `
      .bg-primary { background-color: ${hex} !important; }
      .bg-primary\\/10 { background-color: ${hex}1a !important; }
      .bg-primary\\/20 { background-color: ${hex}33 !important; }
      .bg-primary\\/5 { background-color: ${hex}0d !important; }
      .text-primary { color: ${hex} !important; }
      .border-primary { border-color: ${hex} !important; }
      .border-primary\\/50 { border-color: ${hex}80 !important; }
      .ring-primary { --tw-ring-color: ${hex} !important; }
      .shadow-primary { --tw-shadow-color: ${hex} !important; }
      .from-primary { --tw-gradient-from: ${hex} !important; }
      .hover\\:bg-primary:hover { background-color: ${hex} !important; }
      .hover\\:bg-primary\\/90:hover { background-color: ${hex}e6 !important; }
      .bg-primary\\/90 { background-color: ${hex}e6 !important; }
      .stroke-primary { stroke: ${hex} !important; }
      .fill-primary { fill: ${hex} !important; }
    `
}

export function AccentProvider({ children }: { children: ReactNode }) {
  const [accent, setAccent] = useLocalStorageValue("cashboard-accent", "emerald")

  useEffect(() => {
    applyAccentToDom(accent)
  }, [accent])

  return (
    <AccentContext.Provider value={{ accent, setAccent, accents: ACCENTS }}>
      {children}
    </AccentContext.Provider>
  )
}

export function useAccent() {
  return useContext(AccentContext)
}
