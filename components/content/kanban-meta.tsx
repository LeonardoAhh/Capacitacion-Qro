"use client"

import { createContext, useContext } from "react"
import {
  BellRing, BriefcaseBusiness, CalendarDays, CircleSlash, EllipsisVertical, Flag, ListChecks, ListTodo, Pencil,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import {
  estaVencida, etiquetaPrioridad, etiquetaTipo, formatFechaCorta, formatRango, inicial,
  type KanbanMiembro, type KanbanPrioridad, type KanbanTarjeta, type KanbanTipo,
} from "@/lib/kanban"
import { Pista } from "@/components/ui/tooltip"

/** Piezas compartidas por la vista de tablero y la de lista. */

// Solo la bandera lleva color; el texto de la prioridad la acompaña en tono neutro.
export const COLOR_PRIORIDAD: Record<KanbanPrioridad, string> = {
  alta: "text-destructive",
  media: "text-warning-deep",
  baja: "text-chart-1-deep",
}

const TIPO_ICON: Record<KanbanTipo, typeof ListTodo> = {
  actividad: ListTodo,
  recordatorio: BellRing,
  vacante: BriefcaseBusiness,
  responsabilidad: ListChecks,
}

export function KanbanTipoLabel({ tipo }: { tipo: KanbanTipo }) {
  const Icon = TIPO_ICON[tipo]
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-body-sm text-muted-foreground">
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {etiquetaTipo(tipo)}
    </span>
  )
}

export function KanbanPrioridadFlag({ prioridad }: { prioridad: KanbanPrioridad }) {
  return (
    <span className="flex items-center gap-1 text-body-sm text-muted-foreground">
      <Flag className={cn("size-3.5 shrink-0 fill-current", COLOR_PRIORIDAD[prioridad])} aria-hidden="true" />
      <span className="sr-only">Prioridad </span>{etiquetaPrioridad(prioridad)}
    </span>
  )
}

/**
 * Fechas de la tarjeta en gris. Vencida es la señal que más importa: badge con la fecha límite
 * ("Vencida · 30 nov"), con texto para no depender solo del color.
 */
export function KanbanFechas({ tarjeta }: { tarjeta: KanbanTarjeta }) {
  const rango = formatRango(tarjeta.fecha_inicio, tarjeta.fecha_limite)
  if (!rango) return null
  if (estaVencida(tarjeta) && tarjeta.fecha_limite) {
    return (
      <Badge variant="destructive" size="sm" icon={CalendarDays}>
        Vencida · {formatFechaCorta(tarjeta.fecha_limite)}
      </Badge>
    )
  }
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-body-sm text-muted-foreground">
      <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{rango}</span>
    </span>
  )
}

// Iniciales en tono fuerte: junto a las fotos, un círculo gris claro se perdía sobre la tarjeta.
const AVATAR = "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted-foreground text-eyebrow text-background"

/** Foto de perfil o, sin foto, la inicial. El nombre completo queda en title y para lectores de pantalla. */
export function KanbanAvatar({ miembro, rol = "Responsable", className }: { miembro: KanbanMiembro; rol?: string; className?: string }) {
  return (
    <Pista texto={miembro.nombre}><Avatar className={cn("h-6 w-6", className)}>
      {miembro.avatar_url && <AvatarImage src={miembro.avatar_url} alt="" className="object-cover" />}
      <AvatarFallback aria-hidden="true" className={AVATAR}>{inicial(miembro.nombre)}</AvatarFallback>
      <span className="sr-only">{rol}: {miembro.nombre}</span>
    </Avatar></Pista>
  )
}

const MAX_AVATARES = 3

/** Responsable y colaboradores apilados; a partir del cuarto se muestra "+n". */
export function KanbanPersonas({ tarjeta, miembros }: { tarjeta: KanbanTarjeta; miembros: Map<string, KanbanMiembro> }) {
  const personas = [
    ...(tarjeta.responsable_id ? [{ id: tarjeta.responsable_id, rol: "Responsable" }] : []),
    ...tarjeta.colaboradores.map(id => ({ id, rol: "Colabora" })),
  ].flatMap(persona => {
    const miembro = miembros.get(persona.id)
    return miembro ? [{ ...persona, miembro }] : []
  })
  if (!personas.length) return null
  const ocultas = personas.slice(MAX_AVATARES)
  return (
    <span className="flex shrink-0 items-center -space-x-1.5">
      {personas.slice(0, MAX_AVATARES).map(persona => (
        <KanbanAvatar key={persona.id} miembro={persona.miembro} rol={persona.rol} className="ring-2 ring-card" />
      ))}
      {ocultas.length > 0 && (
        <Pista texto={ocultas.map(persona => persona.miembro.nombre).join(", ")}><span className={cn(AVATAR, "ring-2 ring-card")}>
          <span aria-hidden="true">+{ocultas.length}</span>
          <span className="sr-only">Colaboran también: {ocultas.map(persona => persona.miembro.nombre).join(", ")}</span>
        </span></Pista>
      )}
    </span>
  )
}

/** Bloqueo: una línea con el motivo, para que se entienda sin abrir la tarjeta. */
export function KanbanBloqueo({ tarjeta }: { tarjeta: KanbanTarjeta }) {
  if (!tarjeta.bloqueo_motivo) return null
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-body-sm text-warning-deep">
      <CircleSlash className="size-3.5 shrink-0" aria-hidden="true" />
      <Pista texto={tarjeta.bloqueo_motivo}><span className="truncate">Esperando: {tarjeta.bloqueo_motivo}</span></Pista>
    </p>
  )
}

/** Acciones sobre una tarjeta; las provee la página para no pasarlas por cada nivel. */
export interface KanbanAcciones {
  /** Abre la ficha: vista previa, edición y eliminar. */
  ver: (tarjeta: KanbanTarjeta) => void
  /** Sin ellas (tablero de Reclutamiento) las tarjetas no llevan menú ⋮: el título ya abre la ficha. */
  bloquear?: (tarjeta: KanbanTarjeta) => void
  desbloquear?: (tarjeta: KanbanTarjeta) => void
  /** Tarjeta recién eliminada: muestra el aviso y cae antes de salir del tablero. */
  removingId: string | null
  quitar: (id: string) => void
  /** Tablero de Reclutamiento: cuántos faltan hoy en el puesto de cada vacante (por plantilla_id). */
  faltantes?: ReadonlyMap<string, number>
}

const KanbanAccionesContext = createContext<KanbanAcciones | null>(null)
export const KanbanAccionesProvider = KanbanAccionesContext.Provider

export function useKanbanAcciones(): KanbanAcciones {
  const acciones = useContext(KanbanAccionesContext)
  if (!acciones) throw new Error("useKanbanAcciones requiere KanbanAccionesProvider")
  return acciones
}

/** Menú ⋮: Editar (la ficha, que también elimina) y bloqueo. Para cambiar de columna se arrastra. */
export function KanbanTarjetaMenu({ tarjeta, className }: { tarjeta: KanbanTarjeta; className?: string }) {
  const { ver, bloquear, desbloquear } = useKanbanAcciones()
  const concluida = tarjeta.estado === "concluido"
  if (!bloquear || !desbloquear) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="xs" className={cn("px-1", className)}
          aria-label={`Acciones para ${tarjeta.titulo}`}>
          <EllipsisVertical aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => ver(tarjeta)}><Pencil aria-hidden="true" />Editar</DropdownMenuItem>
        {!concluida && (
          <>
            <DropdownMenuSeparator />
            {tarjeta.bloqueo_motivo ? (
              <DropdownMenuItem onSelect={() => desbloquear(tarjeta)}><CircleSlash aria-hidden="true" />Desbloquear</DropdownMenuItem>
            ) : (
              <DropdownMenuItem onSelect={() => bloquear(tarjeta)}><CircleSlash aria-hidden="true" />Marcar bloqueada</DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
