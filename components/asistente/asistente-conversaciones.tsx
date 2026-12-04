"use client"

import { SquarePen, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Conversacion } from "@/lib/asistente/historial"
import { cn } from "@/lib/utils"
import { Pista } from "@/components/ui/tooltip"

const RELATIVO = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" })

/** "hace 5 minutos", "ayer", "hace 3 días". */
function hace(ms: number): string {
  const minutos = Math.round((ms - Date.now()) / 60_000)
  if (Math.abs(minutos) < 60) return RELATIVO.format(minutos, "minute")
  const horas = Math.round(minutos / 60)
  if (Math.abs(horas) < 24) return RELATIVO.format(horas, "hour")
  return RELATIVO.format(Math.round(horas / 24), "day")
}

/**
 * Conversaciones guardadas en este navegador: abrir una, empezar otra o eliminar. Ocupa el lugar
 * del chat dentro de la ventana; al elegir, vuelve al chat.
 */
export function AsistenteConversaciones({
  conversaciones,
  activa,
  onAbrir,
  onNueva,
  onEliminar,
}: {
  conversaciones: readonly Omit<Conversacion, "mensajes">[]
  activa: string | null
  onAbrir: (id: string) => void
  onNueva: () => void
  onEliminar: (id: string) => void
}) {
  return (
    // Todo el bloque se desplaza si hay muchas; la lista mide lo que sus filas, sin hueco ni scroll propio.
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-label-sm text-foreground">Conversaciones</h3>
        <Button type="button" size="sm" onClick={onNueva}>
          <SquarePen aria-hidden="true" />Nueva consulta
        </Button>
      </div>
      {conversaciones.length === 0 ? (
        <p className="py-8 text-center text-body-sm text-muted-foreground">Aún no hay conversaciones guardadas.</p>
      ) : (
        <ul className="shrink-0 divide-y overflow-hidden rounded-md border" aria-label="Conversaciones guardadas">
          {conversaciones.map(conversacion => {
            const actual = conversacion.id === activa
            return (
              <li key={conversacion.id} className={cn("group flex items-center gap-1 pr-1", actual && "bg-muted/60")}>
                <button
                  type="button"
                  aria-current={actual || undefined}
                  onClick={() => onAbrir(conversacion.id)}
                  className="min-w-0 flex-1 px-3 py-2 text-left focus-inset"
                >
                  <span className="block truncate text-body-md text-foreground">{conversacion.titulo}</span>
                  <span className="block text-body-sm text-muted-foreground">
                    {actual ? "Abierta · " : ""}{hace(conversacion.actualizada)}
                  </span>
                </button>
                <Pista texto={"Eliminar"}><Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="size-8 shrink-0 px-0 text-muted-foreground hover:text-destructive"
                  aria-label={`Eliminar «${conversacion.titulo}»`}
                  onClick={() => onEliminar(conversacion.id)}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button></Pista>
              </li>
            )
          })}
        </ul>
      )}
      <p className="shrink-0 text-body-sm text-muted-foreground">Se guardan en este navegador, hasta 20.</p>
    </div>
  )
}
