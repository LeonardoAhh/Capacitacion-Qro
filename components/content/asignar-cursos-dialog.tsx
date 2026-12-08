"use client"

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import { Check, BadgeAlert } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Checkbox } from "@/components/ui/checkbox"
import { ModalViews } from "@/components/ui/modal-views"
import { ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { SearchInput } from "@/components/ui/search-input"
import { Skeleton } from "@/components/ui/skeleton"
import { useCapacitacion } from "@/lib/hooks"
import type { Course, Position } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"

type Paso = "puesto" | "cursos"

/** Lista con su propio scroll: el modal no crece con cientos de puestos o cursos. */
const LISTA = "max-h-80 overflow-y-auto overscroll-contain rounded-md border"
const FILA = "flex min-h-(--menu-item-height) w-full min-w-0 items-center gap-3 px-3 py-2 text-left text-body-md transition-colors"

/** Sin acentos ni mayúsculas, para buscar "almacen" y encontrar "ALMACÉN". */
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX")

function ListaCargando() {
  return (
    <div role="status" aria-label="Cargando" className="space-y-2">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} aria-hidden="true" className="h-(--menu-item-height) w-full" />)}
    </div>
  )
}

/**
 * Asignar cursos a un puesto desde las acciones rápidas: se busca y elige el puesto y luego se
 * marcan uno o varios cursos. Los que el puesto ya tiene se ven marcados y bloqueados (quitar sigue
 * en la página del puesto). Al guardar vuelve al buscador de puestos; se cierra a mano.
 */
export function AsignarCursosDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const id = useId()
  const capacitacion = useCapacitacion()
  // Las funciones del hook se recrean en cada render: se leen del ref.
  const capacitacionRef = useRef(capacitacion)
  useLayoutEffect(() => { capacitacionRef.current = capacitacion })

  const [paso, setPaso] = useState<Paso>("puesto")
  const [catalogo, setCatalogo] = useState<{ positions: Position[]; courses: Course[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busquedaPuesto, setBusquedaPuesto] = useState("")
  const [puesto, setPuesto] = useState<Position | null>(null)
  // Cursos que el puesto ya tiene; null mientras se leen.
  const [asignados, setAsignados] = useState<Set<string> | null>(null)
  const [siguienteOrden, setSiguienteOrden] = useState(1)
  const [busquedaCurso, setBusquedaCurso] = useState("")
  const [elegidos, setElegidos] = useState<Set<string>>(() => new Set())
  const [saving, setSaving] = useState(false)

  // Cada apertura empieza en el buscador de puestos.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setPaso("puesto")
      setBusquedaPuesto("")
      setPuesto(null)
    }
  }

  // Puestos y cursos se leen una vez, al abrir por primera vez.
  useEffect(() => {
    if (!open || catalogo) return
    let active = true
    const { fetchPositions, fetchCourses } = capacitacionRef.current
    Promise.all([fetchPositions(), fetchCourses()])
      .then(([positions, courses]) => { if (active) { setCatalogo({ positions, courses }); setError(null) } })
      .catch(cause => { if (active) setError(describeSupabaseError(cause, "No se pudieron cargar los puestos y cursos")) })
    return () => { active = false }
  }, [open, catalogo])

  // Al elegir un puesto se leen sus cursos actuales.
  useEffect(() => {
    if (!puesto) return
    let active = true
    capacitacionRef.current.fetchPositionCourses(puesto.id)
      .then(items => {
        if (!active) return
        setAsignados(new Set(items.map(item => item.course_id)))
        setSiguienteOrden(items.length ? Math.max(...items.map(item => item.order_index)) + 1 : 1)
      })
      .catch(cause => { if (active) setError(describeSupabaseError(cause, "No se pudieron cargar los cursos del puesto")) })
    return () => { active = false }
  }, [puesto])

  const elegirPuesto = (position: Position) => {
    setPuesto(position)
    setAsignados(null)
    setElegidos(new Set())
    setBusquedaCurso("")
    setError(null)
    setPaso("cursos")
  }

  const atras = () => {
    setPaso("puesto")
    setPuesto(null)
  }

  /** Puestos que coinciden con la búsqueda, agrupados por departamento. */
  const grupos = useMemo(() => {
    const query = normalizar(busquedaPuesto.trim())
    const porDepto = new Map<string, Position[]>()
    for (const position of catalogo?.positions ?? []) {
      const depto = position.department?.name ?? "Sin departamento"
      if (query && !normalizar(`${position.name} ${depto}`).includes(query)) continue
      porDepto.set(depto, [...(porDepto.get(depto) ?? []), position])
    }
    return [...porDepto].sort(([a], [b]) => a.localeCompare(b, "es-MX"))
  }, [catalogo, busquedaPuesto])

  const cursos = useMemo(() => {
    const query = normalizar(busquedaCurso.trim())
    return (catalogo?.courses ?? []).filter(course => !query || normalizar(course.name).includes(query))
  }, [catalogo, busquedaCurso])

  const alternar = (courseId: string, marcado: boolean) => {
    setElegidos(current => {
      const next = new Set(current)
      if (marcado) next.add(courseId)
      else next.delete(courseId)
      return next
    })
  }

  const guardar = async () => {
    if (!puesto || elegidos.size === 0) return
    setSaving(true)
    // En el orden del catálogo, para que el puesto los liste igual que se ven aquí.
    const ids = (catalogo?.courses ?? []).filter(course => elegidos.has(course.id)).map(course => course.id)
    const result = await capacitacionRef.current.addCoursesToPosition(puesto.id, ids, siguienteOrden)
    setSaving(false)
    if (!result.success) {
      notify.error(result.error ?? "No se pudieron asignar los cursos")
      return
    }
    notify.success(ids.length === 1 ? "Curso asignado" : `${ids.length} cursos asignados`, { description: nombrePropio(puesto.name) })
    setPaso("puesto")
    setPuesto(null)
    setBusquedaPuesto("")
  }

  const subtitulo = paso === "cursos" && puesto
    ? [puesto.department?.name, puesto.name].filter(Boolean).map(texto => nombrePropio(texto)).join(" · ")
    : undefined

  return (
    <ResponsiveShell open={open} onClose={onClose} size="md" title="Asignar cursos">
      <ModalHeader title="Asignar cursos" subtitle={subtitulo} onClose={onClose} />

      <ModalViews view={paso} direction={paso === "cursos" ? 1 : -1} focusOnEnter={paso === "cursos"}>
        {error ? (
          <Alert variant="destructive">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : paso === "puesto" ? (
          <div className="space-y-3">
            <SearchInput label="Buscar puesto" placeholder="Buscar puesto o departamento" value={busquedaPuesto}
              onValueChange={setBusquedaPuesto} autoFocus />
            {!catalogo ? <ListaCargando /> : grupos.length === 0 ? (
              <p className="py-8 text-center text-body-md text-muted-foreground">Ningún puesto coincide con la búsqueda.</p>
            ) : (
              <div className={LISTA}>
                {grupos.map(([depto, positions]) => (
                  <section key={depto} aria-labelledby={`${id}-${depto}`}>
                    <h3 id={`${id}-${depto}`} className="sticky top-0 z-10 border-b bg-muted px-3 py-1.5 text-eyebrow uppercase text-muted-foreground">
                      {nombrePropio(depto)}
                    </h3>
                    <ul>
                      {positions.map(position => (
                        <li key={position.id}>
                          <button type="button" className={`${FILA} hover:bg-accent focus-inset`} onClick={() => elegirPuesto(position)}>
                            <span className="min-w-0 truncate text-foreground">{nombrePropio(position.name)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <SearchInput label="Buscar curso" placeholder="Buscar curso" value={busquedaCurso} onValueChange={setBusquedaCurso} />
            {!asignados ? <ListaCargando /> : cursos.length === 0 ? (
              <p className="py-8 text-center text-body-md text-muted-foreground">Ningún curso coincide con la búsqueda.</p>
            ) : (
              <ul className={LISTA} aria-label="Cursos">
                {cursos.map(course => {
                  const yaTiene = asignados.has(course.id)
                  const checkboxId = `${id}-curso-${course.id}`
                  return (
                    <li key={course.id}>
                      <label htmlFor={checkboxId} className={`${FILA} ${yaTiene ? "cursor-default" : "cursor-pointer hover:bg-accent"}`}>
                        <Checkbox id={checkboxId} checked={yaTiene || elegidos.has(course.id)} disabled={yaTiene || saving}
                          onCheckedChange={value => alternar(course.id, value === true)} />
                        <span className={`min-w-0 flex-1 truncate ${yaTiene ? "text-muted-foreground" : "text-foreground"}`}>{nombrePropio(course.name)}</span>
                        {yaTiene && <span className="flex shrink-0 items-center gap-1 text-body-sm text-muted-foreground"><Check className="size-3.5" aria-hidden="true" />Asignado</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            )}
            <p className="text-body-sm tabular-nums text-muted-foreground" aria-live="polite">
              {elegidos.size === 0 ? "Marca los cursos que quieres agregar." : elegidos.size === 1 ? "1 curso por agregar" : `${elegidos.size} cursos por agregar`}
            </p>
          </div>
        )}
      </ModalViews>

      {paso === "puesto" ? (
        <ModalFooter onCancel={onClose} cancelLabel="Cerrar" />
      ) : (
        <ModalFooter onCancel={atras} cancelLabel="Atrás" onConfirm={() => void guardar()} saving={saving}
          confirmLabel={elegidos.size > 1 ? `Asignar ${elegidos.size}` : "Asignar"} confirmDisabled={elegidos.size === 0} />
      )}
    </ResponsiveShell>
  )
}
