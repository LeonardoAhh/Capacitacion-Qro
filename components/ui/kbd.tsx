"use client"

import type { ReactNode } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { cn } from "@/lib/utils"

/** Tecla o combinación en tooltips y menús ("Ctrl K"), en el estilo de las teclas del sistema. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded border bg-muted px-1 font-sans text-body-sm tabular-nums text-muted-foreground", className)}>
      {children}
    </kbd>
  )
}

/** "⌘" en Mac y iPad; "Ctrl" en los demás. */
export function useTeclaMod(): string {
  return useLecturaNavegador(() => /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl", "Ctrl")
}

/** El foco está en un campo donde se escribe: los atajos de una sola tecla no deben dispararse. */
export function esCampoEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target.isContentEditable
}
