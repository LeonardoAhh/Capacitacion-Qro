"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Spinner } from "@/components/ui/spinner"
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import Link from "next/link"
import { BadgeAlert, Trash2 } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useCapacitacion, useRole } from "@/lib/hooks"
import type { Position, PositionCourse } from "@/lib/hooks"
import { PUESTO_CURSOS_EVENT } from "@/lib/hooks/useCapacitacion"
import { notify } from "@/lib/notify"
import { PLANTILLA_PUESTOS_PATH } from "@/components/content/plantilla-paths"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { Pista } from "@/components/ui/tooltip"
import { SectionTitle } from "@/components/ui/section-title"

type Estado =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "not-found" }
  | { status: "ready"; position: Position; positionCourses: PositionCourse[] }


function PuestoSkeleton() {
  return (
    <div role="status" aria-label="Cargando cursos del puesto" className="grid gap-6 dense:gap-4">
      <div className="grid gap-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-6 w-72 max-w-full" />
      </div>
      <Skeleton aria-hidden="true" className="h-80 rounded-xl" />
    </div>
  )
}

/** Cursos requeridos de un puesto, en orden; quien edita puede quitarlos. Se asignan con Asignar cursos de las acciones rápidas. */
export function CapPuestoCursosPage({ puestoId, junto = false }: {
  puestoId: string
  /** Junto a la lista de Puestos, que ya muestra nombre y departamento: el encabezado queda solo para lectores de pantalla. */
  junto?: boolean
}) {
  const { isReadOnly } = useRole()
  const [estado, setEstado] = useState<Estado>({ status: "loading" })
  const [removingId, setRemovingId] = useState<string | null>(null)
  // Las funciones del hook se recrean en cada render: se leen del ref.
  const capacitacion = useCapacitacion()
  const capacitacionRef = useRef(capacitacion)
  // Se actualiza al confirmar el render, antes de los efectos que lo leen.
  useLayoutEffect(() => { capacitacionRef.current = capacitacion })

  useEffect(() => {
    let active = true
    const { fetchPositions, fetchPositionCourses } = capacitacionRef.current
    Promise.all([fetchPositions(), fetchPositionCourses(puestoId)])
      .then(([positions, positionCourses]) => {
        if (!active) return
        const position = positions.find(item => item.id === puestoId)
        setEstado(position ? { status: "ready", position, positionCourses } : { status: "not-found" })
      })
      .catch(cause => {
        if (active) setEstado({ status: "error", message: describeSupabaseError(cause, "No se pudieron cargar los cursos del puesto") })
      })
    return () => { active = false }
  }, [puestoId])

  /** Vuelve a leer los cursos del puesto tras asignar o quitar. */
  const recargar = useCallback(async () => {
    const positionCourses = await capacitacionRef.current.fetchPositionCourses(puestoId)
    setEstado(current => current.status === "ready" ? { ...current, positionCourses } : current)
  }, [puestoId])

  // Cursos asignados a este puesto desde las acciones rápidas.
  useEffect(() => {
    const alAsignar = (event: Event) => { if ((event as CustomEvent<string>).detail === puestoId) void recargar() }
    window.addEventListener(PUESTO_CURSOS_EVENT, alAsignar)
    return () => window.removeEventListener(PUESTO_CURSOS_EVENT, alAsignar)
  }, [puestoId, recargar])

  if (estado.status === "loading") return <PuestoSkeleton />

  if (estado.status !== "ready") {
    return (
      <Alert variant="destructive" className="grid gap-3">
        <BadgeAlert className="size-4" aria-hidden="true" />
        <AlertDescription>
          {estado.status === "not-found" ? "No se encontró el puesto." : estado.message}
        </AlertDescription>
        <div>
          <Button asChild variant="outline" size="sm"><Link href={PLANTILLA_PUESTOS_PATH}>Volver a puestos</Link></Button>
        </div>
      </Alert>
    )
  }

  const { position, positionCourses } = estado

  const quitar = async (item: PositionCourse) => {
    setRemovingId(item.id)
    const result = await capacitacionRef.current.removeCourseFromPosition(item.id)
    if (result.success) {
      await recargar()
      notify.success("Curso quitado")
    } else {
      notify.error(result.error ?? "No se pudo quitar el curso")
    }
    setRemovingId(null)
  }

  return (
    <div className="grid gap-6 dense:gap-4">
      <header className={junto ? "sr-only" : undefined}>
        <div className="grid min-w-0 gap-1">
          {position.department?.name && <p className="text-body-sm text-muted-foreground">{nombrePropio(position.department.name)}</p>}
          <h2 className="break-words text-heading-md text-foreground">{nombrePropio(position.name)}</h2>
        </div>

      </header>

      <section aria-labelledby="puesto-cursos" className="grid gap-3">
        <SectionTitle as="h3" id="puesto-cursos" count={positionCourses.length}>
          Cursos requeridos
        </SectionTitle>
        {positionCourses.length === 0 ? (
          <EmptyState>
            Este puesto todavía no tiene cursos requeridos.
          </EmptyState>
        ) : (
          <Card asChild className="divide-y divide-border overflow-hidden"><ol>
            {positionCourses.map(item => (
              <li key={item.id} className="flex min-h-(--control-height) min-w-0 items-center gap-3 px-4 py-2">
                <span className="w-6 shrink-0 text-right text-body-sm text-muted-foreground">{item.order_index}</span>
                <Pista texto={nombrePropio(item.course.name)}><span className="min-w-0 flex-1 truncate text-label-sm text-foreground">{nombrePropio(item.course.name)}</span></Pista>
                {item.course.tipo && <span className="hidden shrink-0 text-body-sm text-muted-foreground sm:inline">{item.course.tipo}</span>}
                {!isReadOnly && (
                  <Button destructive type="button" variant="ghost" size="icon" className="shrink-0"
                    disabled={removingId === item.id} aria-label={`Quitar ${nombrePropio(item.course.name)}`} onClick={() => quitar(item)}>
                    {removingId === item.id ? <Spinner /> : <Trash2 aria-hidden="true" />}
                  </Button>
                )}
              </li>
            ))}
          </ol></Card>
        )}
      </section>
    </div>
  )
}
