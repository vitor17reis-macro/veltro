"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { SIDEBAR_ROUTES } from "@/components/navigation/compact-sidebar"
import { Plus, Eye, EyeOff, PanelLeft } from "lucide-react"

interface CommandPaletteProps {
  onNewTransaction: () => void
  onTogglePrivacy: () => void
  onToggleSidebar: () => void
  focusMode: boolean
}

export function CommandPalette({
  onNewTransaction,
  onTogglePrivacy,
  onToggleSidebar,
  focusMode,
}: CommandPaletteProps) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", down)
    return () => window.removeEventListener("keydown", down)
  }, [])

  const runAction = (fn: () => void) => {
    setOpen(false)
    fn()
  }

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Pesquisar página ou ação rápida..." />
      <CommandList>
        <CommandEmpty>Sem resultados encontrados.</CommandEmpty>
        <CommandGroup heading="Ações Rápidas">
          <CommandItem onSelect={() => runAction(onNewTransaction)}>
            <Plus className="mr-2 h-4 w-4 text-emerald-400" />
            <span>Nova Transação</span>
            <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => runAction(onTogglePrivacy)}>
            {focusMode ? (
              <EyeOff className="mr-2 h-4 w-4 text-amber-400" />
            ) : (
              <Eye className="mr-2 h-4 w-4 text-zinc-400" />
            )}
            <span>{focusMode ? "Desativar Modo Privacidade" : "Ativar Modo Privacidade"}</span>
          </CommandItem>
          <CommandItem onSelect={() => runAction(onToggleSidebar)}>
            <PanelLeft className="mr-2 h-4 w-4 text-zinc-400" />
            <span>Alternar Barra Lateral</span>
            <CommandShortcut>⌘B</CommandShortcut>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Navegação">
          {SIDEBAR_ROUTES.map((route) => {
            const Icon = route.icon
            return (
              <CommandItem
                key={route.href}
                onSelect={() => runAction(() => router.push(route.href))}
              >
                <Icon className="mr-2 h-4 w-4 text-zinc-400" />
                <span>{route.label}</span>
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
