"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { BadgeAlert, List, Plus, RotateCw, SquareKanban } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { KanbanCardDialog } from "@/components/content/kanban-card-dialog"
import { KanbanColumn } from "@/components/content/kanban-column"
import { KanbanCardRecord } from "@/components/content/kanban-card-record"
import { KanbanList } from "@/components/content/kanban-list"
import { KanbanAccionesProvider, KanbanAvatar, type KanbanAcciones } from "@/components/content/kanban-meta"
import { KanbanNotaDialog, type KanbanNotaConfig } from "@/components/content/kanban-nota-dialog"
import { useKanban, type CambiosTarjeta } from "@/lib/hooks/useKanban"
import { useUser } from "@/lib/hooks/useUser"
import { notify } from "@/lib/notify"
import {
  enProgresoDe, esConcluidaAntigua, KANBAN_COLUMNAS, leerNuevaTarjeta,
  ordenarTarjetas, PARAM_TARJETA, TIPOS_POR_TABLERO,
  type DatosTarjeta, type KanbanEstado, type KanbanMiembro, type KanbanTablero, type KanbanTarjeta, type TarjetaDesde,
} from "@/lib/kanban"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { fetchAllRows } from "@/lib/supabase/fetchAll"
import { leerPlantillaOcupada } from "@/lib/catalogos/plantilla-autorizada"
import { coberturaDe } from "@/lib/reclutamiento/vacantes"
import { cargarMetas } from "@/lib/reclutamiento/parametros"
import { Pista } from "@/components/ui/tooltip"

type Vista = "tablero" | "lista"
/** Más que la animación de la tarjeta borrada (aviso, caída y cierre del hueco). */
const RESPALDO_BORRADO_MS = 2500

const VISTAS: { value: Vista; label: string; icon: typeof List }[] = [
  { value: "tablero", label: "Tablero", icon: SquareKanban },
  { value: "lista", label: "Lista", icon: List },
]

const esVista = (value: string | null): value is Vista => VISTAS.some(item => item.value === value)

// Preferencia de vista por navegador; si el almacenamiento no está disponible, se usa el tablero.
const VISTA_KEY = "kanban-vista"

function leerVista(): Vista | null {
  try {
    const guardada = window.localStorage.getItem(VISTA_KEY)
    return esVista(guardada) ? guardada : null
  } catch {
    // Sin almacenamiento: se queda la vista por defecto.
    return null
  }
}

function mensaje(cause: unknown, fallback: string) {
  return describeSupabaseError(cause, fallback)
}

/**
 * Enlaces de otros módulos y de los avisos: ?tarjeta=<id> abre el detalle y
 * ?nueva=1&… abre "Nueva tarjeta" con datos. Se atienden una vez y se limpia la URL.
 * Va en Suspense porque lee los parámetros de búsqueda.
 */
function KanbanEnlaces({ listo, onAbrir, onNueva }: {
  listo: boolean
  onAbrir: (id: string) => void
  onNueva: (datos: TarjetaDesde) => void
}) {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    if (!listo || !params.toString()) return
    const id = params.get(PARAM_TARJETA)
    const nueva = leerNuevaTarjeta(params)
    if (id) onAbrir(id)
    else if (nueva) onNueva(nueva)
    router.replace(pathname, { scroll: false })
  }, [listo, params, router, pathname, onAbrir, onNueva])

  return null
}

const SECCION = "flex items-baseline gap-2 text-eyebrow uppercase text-muted-foreground"

/** Faltantes por puesto de la plantilla autorizada (id → cuántos faltan), para las vacantes del tablero. */
function useFaltantesVacantes(activo: boolean): ReadonlyMap<string, number> | undefined {
  const [faltantes, setFaltantes] = useState<ReadonlyMap<string, number>>()
  useEffect(() => {
    if (!activo) return
    let vigente = true
    leerPlantillaOcupada((tabla, columnas) => fetchAllRows(tabla, columnas))
      .then(filas => { if (vigente) setFaltantes(new Map(filas.map(fila => [fila.id, coberturaDe(fila).total]))) })
      // Sin la plantilla, las vacantes se ven igual, solo sin el faltante.
      .catch(error => console.error("No se pudo leer la plantilla para las vacantes:", error))
    return () => { vigente = false }
  }, [activo])
  return faltantes
}

/**
 * Responsabilidades (tablero de Reclutamiento): no avanzan de columna; quedan siempre a la vista,
 * las propias primero. Se abren en su ficha como cualquier tarjeta.
 */
function Responsabilidades({ tarjetas, miembros, userId, onAbrir }: {
  tarjetas: KanbanTarjeta[]
  miembros: Map<string, KanbanMiembro>
  userId: string | null
  onAbrir: (id: string) => void
}) {
  if (!tarjetas.length) return null
  const ordenadas = [...tarjetas].sort((a, b) =>
    Number(b.responsable_id === userId) - Number(a.responsable_id === userId)
    || (miembros.get(a.responsable_id ?? "")?.nombre ?? "").localeCompare(miembros.get(b.responsable_id ?? "")?.nombre ?? "", "es")
    || a.titulo.localeCompare(b.titulo, "es"))
  return (
    <section aria-labelledby="kanban-responsabilidades" className="space-y-2">
      <h2 id="kanban-responsabilidades" className={SECCION}>Responsabilidades <span className="tabular-nums">{tarjetas.length}</span></h2>
      <ul className="grid gap-2 @lg:grid-cols-2 @4xl:grid-cols-4">
        {ordenadas.map(tarjeta => {
          const responsable = tarjeta.responsable_id ? miembros.get(tarjeta.responsable_id) : null
          return (
            <li key={tarjeta.id}>
              <Card asChild interactive>
              <button type="button" onClick={() => onAbrir(tarjeta.id)}
                className="flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-label-sm text-foreground">{tarjeta.titulo}</span>
                  <span className="block truncate text-body-sm text-muted-foreground">{responsable?.nombre ?? "Sin responsable"}</span>
                </span>
                {responsable && <KanbanAvatar miembro={responsable} />}
              </button>
              </Card>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * Kanban de un tablero: el general (/kanban) o el de Reclutamiento (Reclutamiento › Kanban),
 * con las mismas columnas, tarjetas y ficha. En Reclutamiento las responsabilidades van aparte.
 */
export default function KanbanPage({ tablero = "general" }: { tablero?: KanbanTablero }) {
  const {
    tarjetas: todas, miembros, loading, error, recargar, crear, actualizar, mover, eliminar, quitar,
  } = useKanban(tablero)
  const tipos = TIPOS_POR_TABLERO[tablero]
  // Las responsabilidades no van en columnas: tienen su propia franja.
  const responsabilidades = useMemo(() => todas.filter(tarjeta => tarjeta.tipo === "responsabilidad"), [todas])
  const faltantes = useFaltantesVacantes(tablero === "reclutamiento")
  const tarjetas = useMemo(() => todas.filter(tarjeta => tarjeta.tipo !== "responsabilidad"), [todas])
  const userId = useUser().user?.id ?? null
  // La vista guardada se lee al hidratar; la que se elija después manda.
  const guardada = useLecturaNavegador(leerVista, null)
  const [elegida, setVista] = useState<Vista | null>(null)
  const vista = elegida ?? guardada ?? "tablero"
  const [dialog, setDialog] = useState<{ tarjeta: KanbanTarjeta | null; estado: KanbanEstado; base?: DatosTarjeta } | null>(null)
  const [nota, setNota] = useState<KanbanNotaConfig | null>(null)
  // Solo el id: la tarjeta se toma de la lista para reflejar cambios en tiempo real.
  const [detalleId, setDetalleId] = useState<string | null>(null)
  // Tarjeta recién eliminada: muestra el aviso y se recoge (RemovedCard) antes de salir del tablero.
  const [removingId, setRemovingId] = useState<string | null>(null)
  // Las concluidas antiguas quedan ocultas hasta pedirlas; se recuerda solo en esta visita.
  const [verAnteriores, setVerAnteriores] = useState(false)

  function cambiarVista(value: Vista) {
    setVista(value)
    try {
      window.localStorage.setItem(VISTA_KEY, value)
    } catch {
      // No se pudo recordar; la vista cambia igual.
    }
  }

  const miembrosPorId = useMemo(() => new Map(miembros.map(miembro => [miembro.user_id, miembro])), [miembros])

  const antiguas = useMemo(() => tarjetas.filter(tarjeta => esConcluidaAntigua(tarjeta)).length, [tarjetas])
  const porColumna = useMemo(() => {
    const visibles = verAnteriores ? tarjetas : tarjetas.filter(tarjeta => !esConcluidaAntigua(tarjeta))
    return KANBAN_COLUMNAS.map(columna => ({
      ...columna,
      tarjetas: ordenarTarjetas(visibles.filter(tarjeta => tarjeta.estado === columna.estado)),
    }))
  }, [tarjetas, verAnteriores])
  // La lista sigue el orden de las columnas y, dentro de cada estado, el mismo orden del tablero.
  const enLista = useMemo(() => porColumna.flatMap(columna => columna.tarjetas), [porColumna])
  const detalle = detalleId ? todas.find(tarjeta => tarjeta.id === detalleId) ?? null : null

  // Estables para el efecto de KanbanEnlaces.
  const abrirDesdeEnlace = useCallback((id: string) => setDetalleId(id), [setDetalleId])
  const nuevaDesdeEnlace = useCallback((datos: TarjetaDesde) => setDialog({
    tarjeta: null,
    estado: "por_hacer",
    base: {
      tipo: "actividad", estado: "por_hacer", prioridad: "media", responsable_id: null, repeticion: "ninguna", colaboradores: [],
      ...datos,
    },
  }), [setDialog])

  const verAnterioresBoton = antiguas > 0 && (
    <Button type="button" variant="ghost" size="sm" className="self-start px-2 text-muted-foreground"
      onClick={() => setVerAnteriores(current => !current)} aria-pressed={verAnteriores}>
      {verAnteriores ? "Ocultar anteriores" : `Ver anteriores (${antiguas})`}
    </Button>
  )

  /** Límite de trabajo en progreso: solo avisa, no bloquea. */
  function avisarLimite(responsableId: string | null, excluirId?: string) {
    if (!responsableId) return
    const actuales = enProgresoDe(tarjetas, responsableId, excluirId)
    const quien = responsableId === userId ? "Ya tienes" : `${miembrosPorId.get(responsableId)?.nombre ?? "Esta persona"} ya tiene`
    cargarMetas()
      .then(({ limite_en_progreso: limite }) => {
        if (actuales >= limite) notify.warning("Muchas tarjetas en progreso", { description: `${quien} ${actuales}; se sugiere un máximo de ${limite}` })
      })
      .catch(err => console.error("No se pudo leer el límite en progreso:", err))
  }

  /** Cambio rápido desde el menú, con aviso de éxito o error. */
  async function cambiar(tarjeta: KanbanTarjeta, cambios: CambiosTarjeta, exito: string) {
    try {
      await actualizar(tarjeta.id, cambios)
      notify.success(exito)
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo actualizar la tarjeta"))
    }
  }

  async function handleSave(datos: DatosTarjeta) {
    const anterior = dialog?.tarjeta
    if (anterior) {
      await actualizar(anterior.id, datos)
      const concluyoRepetible = anterior.estado !== "concluido" && datos.estado === "concluido" && datos.repeticion !== "ninguna"
      notify.success("Tarjeta actualizada", concluyoRepetible ? { description: "Se programó el siguiente recordatorio" } : undefined)
    } else {
      await crear(datos)
      notify.success("Tarjeta creada")
    }
    const empiezaEnProgreso = datos.estado === "en_progreso"
      && (!anterior || anterior.estado !== "en_progreso" || anterior.responsable_id !== datos.responsable_id)
    if (empiezaEnProgreso) avisarLimite(datos.responsable_id, anterior?.id)
    setDialog(null)
  }

  // Al arrastrar, el cambio ya es visible: solo se avisa si falla o si conviene saber algo más.
  async function handleMove(id: string, estado: KanbanEstado) {
    const tarjeta = tarjetas.find(item => item.id === id)
    try {
      await mover(id, estado)
      if (!tarjeta || tarjeta.estado === estado) return
      // La base de datos crea el siguiente recordatorio; aparece solo en "Por hacer".
      if (estado === "concluido" && tarjeta.repeticion !== "ninguna") notify.success("Se programó el siguiente recordatorio")
      if (estado === "en_progreso") avisarLimite(tarjeta.responsable_id, tarjeta.id)
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo mover la tarjeta"))
    }
  }

  /** Autoguardado desde la ficha: sin aviso de éxito (el estado se ve en el encabezado). */
  async function saveFromFicha(tarjeta: KanbanTarjeta, datos: DatosTarjeta) {
    try {
      await actualizar(tarjeta.id, datos)
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo guardar la tarjeta"))
      return false
    }
    if (tarjeta.estado !== "concluido" && datos.estado === "concluido" && datos.repeticion !== "ninguna") {
      notify.success("Se programó el siguiente recordatorio")
    }
    if (datos.estado === "en_progreso" && (tarjeta.estado !== "en_progreso" || tarjeta.responsable_id !== datos.responsable_id)) {
      avisarLimite(datos.responsable_id, tarjeta.id)
    }
    return true
  }

  /** Saca del tablero una tarjeta ya borrada; se puede llamar más de una vez. */
  function terminarBorrado(id: string) {
    quitar(id)
    setRemovingId(current => current === id ? null : current)
  }

  /** Borrado real desde la ficha; la tarjeta muestra "Tarjeta eliminada" y se recoge (RemovedCard). */
  async function deleteFromFicha(tarjeta: KanbanTarjeta) {
    try {
      await eliminar(tarjeta.id)
      // Se marca aquí y no al cerrar: la ficha se cierra en el mismo instante con su onClose anterior.
      setRemovingId(tarjeta.id)
      // Respaldo si la tarjeta no está a la vista (otra página de la columna): sale igual al terminar el tiempo.
      window.setTimeout(() => terminarBorrado(tarjeta.id), RESPALDO_BORRADO_MS)
      return true
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo eliminar la tarjeta"))
      return false
    }
  }

  const acciones: KanbanAcciones = {
    ver: tarjeta => setDetalleId(tarjeta.id),
    bloquear: tarjeta => setNota({
      title: "Marcar bloqueada",
      description: tarjeta.titulo,
      label: "¿Qué o a quién esperas?",
      required: true,
      confirmLabel: "Marcar bloqueada",
      onSave: async motivo => {
        await actualizar(tarjeta.id, { bloqueo_motivo: motivo })
        notify.success("Tarjeta marcada como bloqueada")
      },
    }),
    desbloquear: tarjeta => void cambiar(tarjeta, { bloqueo_motivo: null }, "Tarjeta desbloqueada"),
    removingId,
    quitar: terminarBorrado,
    faltantes,
  }

  return (
    <KanbanAccionesProvider value={acciones}>
      <Suspense fallback={null}>
        <KanbanEnlaces listo={!loading && !error} onAbrir={abrirDesdeEnlace} onNueva={nuevaDesdeEnlace} />
      </Suspense>
      <div className="@container space-y-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Tabs value={vista} onValueChange={value => cambiarVista(value as Vista)}>
            <TabsList aria-label="Vista">
              {VISTAS.map(item => (
                <Pista texto={item.label} key={item.value}><TabsTrigger value={item.value} className="gap-1.5 px-2.5 max-sm:w-(--control-height) max-sm:px-0">
                  <item.icon className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{item.label}</span>
                </TabsTrigger></Pista>
              ))}
            </TabsList>
          </Tabs>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Pista texto={"Nueva tarjeta"}><Button type="button" size="sm"
              className="w-(--control-height-sm) px-0 @3xl:w-auto @3xl:px-3" disabled={loading || Boolean(error)}
              onClick={() => setDialog({ tarjeta: null, estado: "por_hacer" })}>
              <Plus aria-hidden="true" /><span className="sr-only @3xl:not-sr-only">Nueva tarjeta</span>
            </Button></Pista>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive" className="grid gap-3 p-4 [&>svg]:left-4 [&>svg]:top-4">
            <BadgeAlert className="size-4" aria-hidden="true" />
            <AlertDescription className="text-body-md">{error}</AlertDescription>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => void recargar()}>
                <RotateCw aria-hidden="true" />Reintentar
              </Button>
            </div>
          </Alert>
        ) : loading ? (
          <div role="status" aria-busy="true" className="grid gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
            <span className="sr-only">Cargando tablero</span>
            {KANBAN_COLUMNAS.map(columna => <Skeleton key={columna.estado} aria-hidden="true" className="h-40 rounded-xl" />)}
          </div>
        ) : (
          <>
            <Responsabilidades tarjetas={responsabilidades} miembros={miembrosPorId} userId={userId} onAbrir={setDetalleId} />
            {vista === "lista" ? (
              <div className="grid gap-2">
                <KanbanList tarjetas={enLista} miembros={miembrosPorId} />
                {verAnterioresBoton}
              </div>
            ) : (
              <div className="grid items-start gap-3 @lg:grid-cols-2 @4xl:grid-cols-4">
                {/* Columnas por el ancho de la página (@container), no de la pantalla: con el panel
                    derecho abierto bajan a 2 o 1 en lugar de quedar 4 angostas. */}
                {porColumna.map(columna => (
                  <KanbanColumn key={columna.estado} estado={columna.estado} label={columna.label} tarjetas={columna.tarjetas}
                    miembros={miembrosPorId}
                    footer={columna.estado === "concluido" ? verAnterioresBoton : undefined}
                    onDropCard={(id, estado) => void handleMove(id, estado)} />
                ))}
              </div>
            )}
          </>
        )}

        {dialog && (
          <KanbanCardDialog key={dialog.tarjeta?.id ?? `nueva-${dialog.estado}`} tarjeta={dialog.tarjeta}
            estadoInicial={dialog.estado} base={dialog.base} miembros={miembros} tipos={tipos}
            onClose={() => setDialog(null)} onSave={handleSave} />
        )}
        {!dialog && (
          <KanbanCardRecord key={detalle?.id ?? "sin-ficha"} tarjeta={detalle} miembros={miembros} miembrosPorId={miembrosPorId} tipos={tipos}
            onClose={() => setDetalleId(null)}
            onSave={saveFromFicha}
            onDelete={deleteFromFicha} />
        )}
        {nota && <KanbanNotaDialog config={nota} onClose={() => setNota(null)} />}
      </div>
    </KanbanAccionesProvider>
  )
}
