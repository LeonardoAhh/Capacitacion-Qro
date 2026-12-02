"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useLecturaNavegador } from "@/lib/hooks/useLecturaNavegador"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { AlertCircle, CalendarRange, ChevronLeft, ChevronRight, LayoutTemplate, List, Plus, RotateCw, SquareKanban } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { DIAS_SEMANA, KanbanCalendar } from "@/components/content/kanban-calendar"
import { KanbanCardDialog } from "@/components/content/kanban-card-dialog"
import { KanbanColumn } from "@/components/content/kanban-column"
import { KanbanCardRecord } from "@/components/content/kanban-card-record"
import { KanbanList } from "@/components/content/kanban-list"
import { KanbanAccionesProvider, type KanbanAcciones, type ResumenTarjeta } from "@/components/content/kanban-meta"
import { KanbanMiDia } from "@/components/content/kanban-mi-dia"
import { KanbanNotaDialog, type KanbanNotaConfig } from "@/components/content/kanban-nota-dialog"
import { KanbanPlantillasDialog } from "@/components/content/kanban-plantillas-dialog"
import { useKanban, type CambiosTarjeta } from "@/lib/hooks/useKanban"
import { useUser } from "@/lib/hooks/useUser"
import { notify } from "@/lib/notify"
import {
  enProgresoDe, esConcluidaAntigua, formatFechaCorta, hoyISO, inicioSemana, KANBAN_COLUMNAS, leerNuevaTarjeta, LIMITE_EN_PROGRESO,
  MAX_TITULO, ordenarTarjetas, PARAM_TARJETA, plantillaDesdeTarjeta, sumarDias,
  type DatosTarjeta, type KanbanEstado, type KanbanPlantilla, type KanbanTarjeta, type TarjetaDesde,
} from "@/lib/kanban"
import { describeSupabaseError } from "@/lib/supabase/errors"

type Vista = "tablero" | "lista" | "calendario"
/** Más que la animación de la tarjeta borrada (aviso, caída y cierre del hueco). */
const RESPALDO_BORRADO_MS = 2500

const VISTAS: { value: Vista; label: string; icon: typeof List }[] = [
  { value: "tablero", label: "Tablero", icon: SquareKanban },
  { value: "lista", label: "Lista", icon: List },
  { value: "calendario", label: "Semana", icon: CalendarRange },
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

export default function KanbanPage() {
  const {
    tarjetas, miembros, plantillas, miDia, loading, error, recargar,
    pasos, comentarios, crear, actualizar, mover, eliminar, quitar, alternarMiDia, crearPlantilla, eliminarPlantilla,
    agregarPaso, marcarPaso, eliminarPaso, comentar, eliminarComentario,
  } = useKanban()
  const userId = useUser().user?.id ?? null
  // La vista guardada se lee al hidratar; la que se elija después manda.
  const guardada = useLecturaNavegador(leerVista, null)
  const [elegida, setVista] = useState<Vista | null>(null)
  const vista = elegida ?? guardada ?? "tablero"
  const hoy = hoyISO()
  const semanaActual = inicioSemana(hoy)
  const [semanaInicio, setSemanaInicio] = useState(semanaActual)
  const semanaFin = sumarDias(semanaInicio, DIAS_SEMANA - 1)
  const [dialog, setDialog] = useState<{ tarjeta: KanbanTarjeta | null; estado: KanbanEstado; base?: DatosTarjeta; duplicando?: boolean } | null>(null)
  const [nota, setNota] = useState<KanbanNotaConfig | null>(null)
  // Solo el id: la tarjeta se toma de la lista para reflejar cambios en tiempo real.
  const [detalleId, setDetalleId] = useState<string | null>(null)
  // Tarjeta recién eliminada: muestra el aviso y cae (RemovedCard) antes de salir del tablero.
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [verPlantillas, setVerPlantillas] = useState(false)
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
  const deMiDia = useMemo(() => ordenarTarjetas(tarjetas.filter(tarjeta => miDia.has(tarjeta.id))), [tarjetas, miDia])
  const resumenes = useMemo(() => {
    const mapa = new Map<string, ResumenTarjeta>()
    const de = (id: string) => {
      const actual = mapa.get(id) ?? { pasos: 0, hechos: 0, comentarios: 0 }
      mapa.set(id, actual)
      return actual
    }
    for (const paso of pasos) {
      const resumen = de(paso.tarjeta_id)
      resumen.pasos += 1
      if (paso.hecho) resumen.hechos += 1
    }
    for (const comentario of comentarios) de(comentario.tarjeta_id).comentarios += 1
    return mapa
  }, [pasos, comentarios])
  const detalle = detalleId ? tarjetas.find(tarjeta => tarjeta.id === detalleId) ?? null : null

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
    if (actuales < LIMITE_EN_PROGRESO) return
    const quien = responsableId === userId ? "Ya tienes" : `${miembrosPorId.get(responsableId)?.nombre ?? "Esta persona"} ya tiene`
    notify.warning(`${quien} ${actuales} en progreso`, { description: `Se sugiere un máximo de ${LIMITE_EN_PROGRESO}` })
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

  /** Borrado real desde la ficha; la tarjeta muestra "Tarjeta eliminada" y cae (RemovedCard). */
  async function deleteFromFicha(tarjeta: KanbanTarjeta) {
    try {
      await eliminar(tarjeta.id)
      if (vista === "calendario") {
        // El calendario no dibuja tarjetas: sale de una vez, sin animación.
        terminarBorrado(tarjeta.id)
        return true
      }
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

  async function handleDeleteComentario(id: string) {
    const confirmed = await notify.confirm({
      title: "Eliminar comentario",
      description: "Se eliminará tu comentario para todo el equipo.",
      confirmLabel: "Eliminar",
      tone: "destructive",
      appearance: "minimal",
    })
    if (!confirmed) return
    try {
      await eliminarComentario(id)
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo eliminar el comentario"))
    }
  }

  async function handleDeletePlantilla(plantilla: KanbanPlantilla) {
    const confirmed = await notify.confirm({
      title: "Eliminar plantilla",
      description: `Se eliminará «${plantilla.nombre}» para todo el equipo. Las tarjetas creadas con ella no cambian.`,
      confirmLabel: "Eliminar",
      tone: "destructive",
      appearance: "minimal",
    })
    if (!confirmed) return
    try {
      await eliminarPlantilla(plantilla.id)
      notify.success("Plantilla eliminada")
    } catch (cause) {
      notify.error(mensaje(cause, "No se pudo eliminar la plantilla"))
    }
  }

  const acciones: KanbanAcciones = {
    userId,
    miDia,
    resumenes,
    ver: tarjeta => setDetalleId(tarjeta.id),
    mover: (tarjeta, estado) => void handleMove(tarjeta.id, estado),
    duplicar: tarjeta => {
      const { tipo, estado, prioridad, titulo, descripcion, fecha_inicio, fecha_limite, responsable_id, repeticion, colaboradores } = tarjeta
      setDialog({
        tarjeta: null, estado, duplicando: true,
        base: { tipo, estado, prioridad, titulo, descripcion, fecha_inicio, fecha_limite, responsable_id, repeticion, colaboradores },
      })
    },
    guardarPlantilla: tarjeta => setNota({
      title: "Guardar como plantilla",
      description: tarjeta.titulo,
      label: "Nombre de la plantilla",
      required: true,
      confirmLabel: "Guardar plantilla",
      inicial: tarjeta.titulo.slice(0, MAX_TITULO),
      maxLength: MAX_TITULO,
      onSave: async nombre => {
        await crearPlantilla(plantillaDesdeTarjeta(tarjeta, nombre))
        notify.success("Plantilla guardada")
      },
    }),
    alternarMiDia: tarjeta => {
      const agregar = !miDia.has(tarjeta.id)
      alternarMiDia(tarjeta.id, agregar)
        .then(() => notify.success(agregar ? "Agregada a tu día" : "Quitada de tu día"))
        .catch(cause => notify.error(mensaje(cause, "No se pudo actualizar tu día")))
    },
    pedirApoyo: tarjeta => setNota({
      title: "Pedir apoyo",
      description: tarjeta.titulo,
      label: "¿En qué necesitas apoyo?",
      required: false,
      confirmLabel: "Pedir apoyo",
      onSave: async texto => {
        await actualizar(tarjeta.id, { necesita_apoyo: true, apoyo_nota: texto || null })
        notify.success("El equipo verá que pides apoyo")
      },
    }),
    quitarApoyo: tarjeta => void cambiar(tarjeta, { necesita_apoyo: false, apoyo_nota: null }, "Pedido de apoyo retirado"),
    // Sin responsable, quien toma la tarjeta queda a cargo; si ya hay uno, se suma como colaborador.
    tomar: tarjeta => {
      if (!userId) return
      const cambios: CambiosTarjeta = tarjeta.responsable_id
        ? { colaboradores: [...tarjeta.colaboradores, userId] }
        : { responsable_id: userId }
      void cambiar(tarjeta, { ...cambios, necesita_apoyo: false, apoyo_nota: null },
        tarjeta.responsable_id ? "Te sumaste como colaborador" : "Ahora eres responsable")
    },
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
                <TabsTrigger key={item.value} value={item.value} className="gap-1.5 px-2.5 max-sm:w-(--control-height) max-sm:px-0" title={item.label}>
                  <item.icon className="size-4" aria-hidden="true" /><span className="max-sm:sr-only">{item.label}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {vista === "calendario" && !loading && !error && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button type="button" variant="ghost" size="xs" className="px-1 text-muted-foreground" aria-label="Semana anterior"
                onClick={() => setSemanaInicio(sumarDias(semanaInicio, -DIAS_SEMANA))}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <h2 id="kanban-semana" className="whitespace-nowrap px-1 text-label-sm tabular-nums text-foreground">
                {formatFechaCorta(semanaInicio)} a {formatFechaCorta(semanaFin)}
              </h2>
              <Button type="button" variant="ghost" size="xs" className="px-1 text-muted-foreground" aria-label="Semana siguiente"
                onClick={() => setSemanaInicio(sumarDias(semanaInicio, DIAS_SEMANA))}>
                <ChevronRight aria-hidden="true" />
              </Button>
              {semanaInicio !== semanaActual && (
                <Button type="button" variant="ghost" size="xs" className="text-muted-foreground"
                  onClick={() => setSemanaInicio(semanaActual)}>
                  Hoy
                </Button>
              )}
            </div>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {plantillas.length > 0 && (
              <Button type="button" variant="outline" size="sm" className="w-(--control-height-sm) px-0" aria-label={`Plantillas (${plantillas.length})`} title="Plantillas"
                onClick={() => setVerPlantillas(true)}>
                <LayoutTemplate aria-hidden="true" />
              </Button>
            )}
            <Button type="button" size="sm" title="Nueva tarjeta"
              className="w-(--control-height-sm) px-0 @3xl:w-auto @3xl:px-3" disabled={loading || Boolean(error)}
              onClick={() => setDialog({ tarjeta: null, estado: "por_hacer" })}>
              <Plus aria-hidden="true" /><span className="sr-only @3xl:not-sr-only">Nueva tarjeta</span>
            </Button>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive" className="grid gap-3 p-4 [&>svg]:left-4 [&>svg]:top-4">
            <AlertCircle className="size-4" aria-hidden="true" />
            <AlertDescription className="text-body-md">{error}</AlertDescription>
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => void recargar()}>
                <RotateCw aria-hidden="true" />Reintentar
              </Button>
            </div>
          </Alert>
        ) : loading ? (
          <div role="status" aria-busy="true" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <span className="sr-only">Cargando tablero</span>
            {KANBAN_COLUMNAS.map(columna => <Skeleton key={columna.estado} aria-hidden="true" className="h-40 rounded-xl" />)}
          </div>
        ) : (
          <>
            <KanbanMiDia tarjetas={deMiDia} />
            {vista === "calendario" ? (
              <KanbanCalendar tarjetas={tarjetas} inicio={semanaInicio} hoy={hoy} />
            ) : vista === "lista" ? (
              <div className="grid gap-2">
                <KanbanList tarjetas={enLista} miembros={miembrosPorId} />
                {verAnterioresBoton}
              </div>
            ) : (
              <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-4">
                {porColumna.map(columna => (
                  <KanbanColumn key={columna.estado} estado={columna.estado} label={columna.label} tarjetas={columna.tarjetas}
                    miembros={miembrosPorId}
                    onAdd={estado => setDialog({ tarjeta: null, estado })}
                    footer={columna.estado === "concluido" ? verAnterioresBoton : undefined}
                    onDropCard={(id, estado) => void handleMove(id, estado)} />
                ))}
              </div>
            )}
          </>
        )}

        {dialog && (
          <KanbanCardDialog key={dialog.tarjeta?.id ?? `nueva-${dialog.estado}`} tarjeta={dialog.tarjeta}
            estadoInicial={dialog.estado} base={dialog.base} duplicando={dialog.duplicando} miembros={miembros} plantillas={plantillas}
            onClose={() => setDialog(null)} onSave={handleSave} />
        )}
        {!dialog && (
          <KanbanCardRecord key={detalle?.id ?? "sin-ficha"} tarjeta={detalle} miembros={miembros} miembrosPorId={miembrosPorId} userId={userId}
            pasos={detalle ? pasos.filter(paso => paso.tarjeta_id === detalle.id) : []}
            comentarios={detalle ? comentarios.filter(comentario => comentario.tarjeta_id === detalle.id) : []}
            onClose={() => setDetalleId(null)}
            onSave={saveFromFicha}
            onDelete={deleteFromFicha}
            onAgregarPaso={texto => detalle ? agregarPaso(detalle.id, texto) : Promise.resolve()}
            onMarcarPaso={(paso, hecho) => {
              marcarPaso(paso.id, hecho).catch(cause => notify.error(mensaje(cause, "No se pudo actualizar el paso")))
            }}
            onEliminarPaso={paso => {
              eliminarPaso(paso.id).catch(cause => notify.error(mensaje(cause, "No se pudo eliminar el paso")))
            }}
            onComentar={texto => detalle ? comentar(detalle.id, texto) : Promise.resolve()}
            onEliminarComentario={comentario => void handleDeleteComentario(comentario.id)} />
        )}
        {nota && <KanbanNotaDialog config={nota} onClose={() => setNota(null)} />}
        {verPlantillas && (
          <KanbanPlantillasDialog plantillas={plantillas} onClose={() => setVerPlantillas(false)}
            onDelete={plantilla => void handleDeletePlantilla(plantilla)} />
        )}
      </div>
    </KanbanAccionesProvider>
  )
}
