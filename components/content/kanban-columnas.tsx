"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight, Ellipsis, EyeOff, SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { KANBAN_COLUMNAS, type KanbanEstado, type KanbanTablero } from "@/lib/kanban"

export interface ColumnasKanban {
  /** Todas las columnas, en el orden elegido. */
  orden: KanbanEstado[]
  ocultas: KanbanEstado[]
}

const TODAS = KANBAN_COLUMNAS.map(columna => columna.estado)

/** Lo guardado se valida: estados que ya no existen se descartan y los nuevos se agregan al final. */
export function leerColumnas(texto: string | null): ColumnasKanban {
  let guardado: Partial<ColumnasKanban> = {}
  try { guardado = texto ? JSON.parse(texto) : {} } catch { /* dañado: se usa el orden de siempre */ }
  const validos = (lista: unknown) => Array.isArray(lista) ? lista.filter((estado): estado is KanbanEstado => (TODAS as unknown[]).includes(estado)) : []
  const orden = [...new Set(validos(guardado.orden))]
  const ocultas = validos(guardado.ocultas)
  return {
    orden: [...orden, ...TODAS.filter(estado => !orden.includes(estado))],
    // Nunca todas ocultas: el tablero quedaría vacío sin forma de volver.
    ocultas: ocultas.length >= TODAS.length ? [] : ocultas,
  }
}

/**
 * Orden y columnas ocultas del tablero, por tablero y en este navegador (como las columnas de las
 * tablas). Solo cambia cómo se ve: las tarjetas y sus estados no se tocan.
 */
export function useColumnasKanban(tablero: KanbanTablero) {
  const key = `kanban-columnas-${tablero}`
  const guardada = useLecturaNavegador(() => {
    try { return window.localStorage.getItem(key) } catch { return null }
  }, null)
  const [elegida, setElegida] = useState<ColumnasKanban | null>(null)
  const columnas = elegida ?? leerColumnas(guardada)
  const visibles = columnas.orden.filter(estado => !columnas.ocultas.includes(estado))

  const guardar = (siguiente: ColumnasKanban) => {
    setElegida(siguiente)
    try { window.localStorage.setItem(key, JSON.stringify(siguiente)) } catch { /* sin almacenamiento: dura la visita */ }
  }

  /** Cambia de lugar con la columna visible de al lado; las ocultas no cuentan. */
  const mover = (estado: KanbanEstado, paso: -1 | 1) => {
    const vecina = visibles[visibles.indexOf(estado) + paso]
    if (!vecina) return
    guardar({ ...columnas, orden: columnas.orden.map(e => e === estado ? vecina : e === vecina ? estado : e) })
  }

  const mostrar = (estado: KanbanEstado, visible: boolean) => {
    if (!visible && visibles.length <= 1) return
    guardar({ ...columnas, ocultas: visible ? columnas.ocultas.filter(e => e !== estado) : [...columnas.ocultas, estado] })
  }

  return { columnas, visibles, mover, mostrar }
}

/** Menú ⋯ del encabezado de una columna: moverla o ocultarla. */
export function KanbanColumnaMenu({ label, primera, ultima, unica, onMover, onOcultar }: {
  label: string
  primera: boolean
  ultima: boolean
  /** La única visible no se oculta. */
  unica: boolean
  onMover: (paso: -1 | 1) => void
  onOcultar: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="xs" className="px-1 text-muted-foreground" aria-label={`Opciones de ${label}`}>
          <Ellipsis aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={primera} onSelect={() => onMover(-1)}><ChevronLeft aria-hidden="true" />Mover a la izquierda</DropdownMenuItem>
        <DropdownMenuItem disabled={ultima} onSelect={() => onMover(1)}><ChevronRight aria-hidden="true" />Mover a la derecha</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={unica} onSelect={onOcultar}><EyeOff aria-hidden="true" />Ocultar columna</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** "Columnas" en la barra: volver a mostrar las ocultas, como en las tablas (DataTableColumnsMenu). */
export function KanbanColumnasMenu({ columnas, onMostrar }: {
  columnas: ColumnasKanban
  onMostrar: (estado: KanbanEstado, visible: boolean) => void
}) {
  const visibles = columnas.orden.length - columnas.ocultas.length
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <SlidersHorizontal aria-hidden="true" />
          Columnas
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {columnas.orden.map(estado => {
          const visible = !columnas.ocultas.includes(estado)
          return (
            <DropdownMenuCheckboxItem key={estado} checked={visible} disabled={visible && visibles <= 1}
              onCheckedChange={checked => onMostrar(estado, checked === true)}
              onSelect={event => event.preventDefault()}>
              {KANBAN_COLUMNAS.find(columna => columna.estado === estado)?.label ?? estado}
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
