"use client"

import type { ReactNode } from "react"
import { CircleHelp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

/**
 * Ayuda contextual de una barra: botón de ícono compacto que abre una nota breve.
 * Se abre con clic o Enter y se cierra con Escape o tocando afuera (sirve en táctil, a diferencia del tooltip).
 */
export function HelpPopover({ label, children }: { label: string; children: ReactNode }) {
  return <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" size="sm" aria-label={label} className="w-(--control-height-sm) shrink-0 px-0">
        <CircleHelp aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" aria-label={label}>{children}</PopoverContent>
  </Popover>
}
