"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { BookOpen, CalendarCheck2, ClipboardPenLine, SlidersHorizontal } from "lucide-react"
import { IluoRana } from "./iluo-rana"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { useHeaderTrail } from "@/components/ui/header-trail"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { SectionTitle } from "@/components/ui/section-title"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SkeletonList } from "@/components/ui/skeleton"
import { useRole, useUser } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import {
  calcularResumenExamen,
  calcularResumenPerfil,
  nombreUsuarioPerfil,
  procesosParaPuesto,
  type EtapaCorte,
  type IluoCorte,
  type IluoEvaluacion,
  type IluoRespuesta,
  type NivelIluo,
} from "@/lib/reclutamiento/perfil"
import {
  cargarDatosPerfil,
  eliminarLineaRoja,
  eliminarPreguntaIluo,
  eliminarProcesoIluo,
  eliminarPruebaIluo,
  guardarCorteIluo,
  guardarEvaluacionIluo,
  guardarLineaRoja,
  guardarPreguntaIluo,
  guardarProcesoIluo,
  guardarPruebaIluo,
  responderPreguntaIluo,
  solicitarRevisionIluo,
  type DatosLineaRoja,
  type DatosPerfilPagina,
  type DatosPreguntaIluo,
  type DatosProcesoIluo,
  type DatosPruebaIluo,
} from "@/lib/reclutamiento/perfil-datos"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { AutorizacionesVista } from "./autorizaciones-vista"
import { CatalogoVista } from "./catalogo-vista"
import { EvaluacionVista } from "./evaluacion-vista"
import { PlanEtapasVista } from "./plan-etapas-vista"
import { ProcesoPanel } from "./proceso-panel"

type Apartado = "avance" | "guia" | "catalogo"

const CACHE_KEY = "reclutamiento.perfil.datos.v2"

/** El examen abierto desde Mi avance: se suma a la ruta del header y su "volver" regresa al avance. */
function EvaluacionDetalle({ onVolver, ...vista }: Parameters<typeof EvaluacionVista>[0] & { onVolver: () => void }) {
  useHeaderTrail(2, [{ label: "Evaluación" }], onVolver)
  return <EvaluacionVista {...vista} />
}

export function PerfilPage() {
  const { user } = useUser()
  const { role } = useRole()
  const esCoordinador = role === "dev"

  const [datos, setDatos] = useState<DatosPerfilPagina | null>(() => recordado<DatosPerfilPagina>(CACHE_KEY))
  const [error, setError] = useState<string | null>(null)
  const [apartado, setApartado] = useRecordado<Apartado>("perfil.apartado", "avance")
  const [usuarioElegido, setUsuarioElegido] = useRecordado<string>("perfil.usuario", "")
  const [procesoAbiertoId, setProcesoAbiertoId] = useState<string | null>(null)
  const [verEvaluacion, setVerEvaluacion] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const nuevos = await cargarDatosPerfil()
      setDatos(recordar(CACHE_KEY, nuevos))
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el perfil de onboarding")
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura asíncrona con respaldo en caché.
  useEffect(() => { void cargar() }, [cargar])

  const usuarioActivo = useMemo(() => {
    if (!datos || datos.usuarios.length === 0) return null
    if (!esCoordinador) {
      return datos.usuarios.find(u => u.user_id === user?.id) ?? datos.usuarios[0]
    }
    if (usuarioElegido) {
      const encontrado = datos.usuarios.find(u => u.user_id === usuarioElegido)
      if (encontrado) return encontrado
    }
    return datos.usuarios[0]
  }, [datos, esCoordinador, usuarioElegido, user?.id])

  const userIdActivo = usuarioActivo?.user_id ?? null

  const procesosAplicables = useMemo(
    () => (datos ? procesosParaPuesto(datos.procesos, usuarioActivo?.puesto ?? null) : []),
    [datos, usuarioActivo?.puesto],
  )

  const evaluacionesMap = useMemo(() => {
    const mapa = new Map<string, IluoEvaluacion>()
    if (!datos || !userIdActivo) return mapa
    for (const ev of datos.evaluaciones) {
      if (ev.user_id === userIdActivo) mapa.set(ev.proceso_id, ev)
    }
    return mapa
  }, [datos, userIdActivo])

  const cortesMap = useMemo(() => {
    const mapa = new Map<EtapaCorte, IluoCorte>()
    if (!datos || !userIdActivo) return mapa
    for (const c of datos.cortes) {
      if (c.user_id === userIdActivo) mapa.set(c.etapa, c)
    }
    return mapa
  }, [datos, userIdActivo])

  const respuestasMap = useMemo(() => {
    const mapa = new Map<string, IluoRespuesta>()
    if (!datos || !userIdActivo) return mapa
    for (const r of datos.respuestas) {
      if (r.user_id === userIdActivo) mapa.set(r.pregunta_id, r)
    }
    return mapa
  }, [datos, userIdActivo])

  const resumen = useMemo(
    () => calcularResumenPerfil(procesosAplicables, evaluacionesMap, usuarioActivo?.fecha_ingreso ?? null),
    [procesosAplicables, evaluacionesMap, usuarioActivo?.fecha_ingreso],
  )

  const procesoAbierto = useMemo(
    () => (datos?.procesos.find(p => p.id === procesoAbiertoId) ?? null),
    [datos, procesoAbiertoId],
  )

  const examen = useMemo(
    () => calcularResumenExamen(datos?.preguntas.filter(q => q.activo) ?? [], respuestasMap),
    [datos, respuestasMap],
  )

  // Quien ya respondió todo su examen deja de ver el aviso (el coordinador lo sigue viendo en perfiles ajenos).
  // Si lo termina en esta visita sigue a la vista, para que vea el resultado de su última respuesta.
  const [entrada] = useState(() => Date.now())
  const examenCerrado = useMemo(() => {
    if (!datos || !userIdActivo || userIdActivo !== user?.id) return false
    return examen.total > 0 && examen.respondidas === examen.total
      && [...respuestasMap.values()].every(r => Date.parse(r.respondida_en) < entrada)
  }, [datos, userIdActivo, user?.id, examen, respuestasMap, entrada])
  const mostrarEvaluacion = examen.total > 0 && !examenCerrado

  const apartados = useMemo<SectionNavItem<Apartado>[]>(() => {
    const base: SectionNavItem<Apartado>[] = [
      { id: "avance", label: esCoordinador ? "Avance" : "Mi avance", icon: CalendarCheck2, count: resumen.solicitudesPendientes },
      { id: "guia", label: "Guía", icon: BookOpen },
    ]
    if (esCoordinador) {
      base.push({ id: "catalogo", label: "Catálogo", icon: SlidersHorizontal })
    }
    return base
  }, [esCoordinador, resumen.solicitudesPendientes])

  // Lo recordado de la versión con más apartados (matriz, plan…) cae en Mi avance.
  const apartadoActivo: Apartado =
    apartado === "guia" || (apartado === "catalogo" && esCoordinador) ? apartado : "avance"
  const enEvaluacion = apartadoActivo === "avance" && verEvaluacion && mostrarEvaluacion

  async function manejarGuardarEvaluacion(procesoId: string, nivel: NivelIluo | null, comentario: string | null) {
    if (!userIdActivo) return
    await guardarEvaluacionIluo({
      user_id: userIdActivo,
      proceso_id: procesoId,
      nivel,
      comentario,
      evaluado_por: user?.id ?? null,
    })
    notify.success(nivel ? `Nivel actualizado a ${nivel}` : "Evaluación limpiada")
    await cargar()
  }

  async function manejarSolicitarRevision(procesoId: string, activar: boolean, nota: string | null) {
    if (!userIdActivo) return
    await solicitarRevisionIluo({
      user_id: userIdActivo,
      proceso_id: procesoId,
      activar,
      nota,
    })
    notify.success(activar ? "Revisión solicitada" : "Solicitud retirada")
    await cargar()
  }

  async function manejarResponderPregunta(preguntaId: string, opcion: number) {
    if (!userIdActivo) return
    try {
      const correcta = await responderPreguntaIluo({
        user_id: userIdActivo,
        pregunta_id: preguntaId,
        opcion,
      })
      if (correcta) notify.success("Respuesta correcta")
      else notify.info("Respuesta por reforzar", { description: "Revisa la referencia debajo de la pregunta." })
      await cargar()
    } catch (err) {
      notify.error("No se pudo registrar la respuesta", {
        description: err instanceof Error ? err.message : undefined,
      })
    }
  }

  async function manejarGuardarCorte(corte: {
    etapa: EtapaCorte
    completado: boolean
    fecha_revision: string | null
    porcentaje_avance: number | null
    acuerdos: string | null
  }) {
    if (!userIdActivo) return
    await guardarCorteIluo({
      user_id: userIdActivo,
      ...corte,
      revisado_por: user?.id ?? null,
    })
    notify.success(`Cierre de ${corte.etapa} días guardado`)
    await cargar()
  }

  async function manejarGuardarProceso(id: string | null, proceso: DatosProcesoIluo) {
    await guardarProcesoIluo(id, proceso)
    notify.success(id ? "Proceso actualizado" : "Proceso agregado")
    await cargar()
  }

  async function manejarEliminarProceso(id: string) {
    await eliminarProcesoIluo(id)
    notify.success("Proceso eliminado")
    await cargar()
  }

  async function manejarGuardarPregunta(id: string | null, pregunta: DatosPreguntaIluo) {
    await guardarPreguntaIluo(id, pregunta)
    notify.success(id ? "Pregunta actualizada" : "Pregunta agregada")
    await cargar()
  }

  async function manejarEliminarPregunta(id: string) {
    await eliminarPreguntaIluo(id)
    notify.success("Pregunta eliminada")
    await cargar()
  }

  async function manejarGuardarLineaRoja(id: string | null, regla: DatosLineaRoja) {
    await guardarLineaRoja(id, regla)
    notify.success(id ? "Regla actualizada" : "Regla agregada")
    await cargar()
  }

  async function manejarEliminarLineaRoja(id: string) {
    await eliminarLineaRoja(id)
    notify.success("Regla eliminada")
    await cargar()
  }

  async function manejarGuardarPrueba(id: string | null, prueba: DatosPruebaIluo) {
    await guardarPruebaIluo(id, prueba)
    notify.success(id ? "Prueba actualizada" : "Prueba agregada")
    await cargar()
  }

  async function manejarEliminarPrueba(id: string) {
    await eliminarPruebaIluo(id)
    notify.success("Prueba eliminada")
    await cargar()
  }

  if (error && !datos) {
    return (
      <ErrorState
        fullScreen={false}
        title="No se pudo cargar el perfil de onboarding"
        description={error}
        primaryAction={{ label: "Reintentar", onClick: () => void cargar() }}
      />
    )
  }

  if (!datos) {
    return <SkeletonList label="Cargando perfil de reclutamiento" rows={5} />
  }

  if (!usuarioActivo && apartadoActivo !== "catalogo") {
    return (
      <Card>
        <EmptyState
          title={esCoordinador ? "No hay analistas de reclutamiento vinculados" : "Perfil exclusivo del equipo de Reclutamiento"}
          description={
            esCoordinador
              ? "Asegúrate de que tus analistas de reclutamiento tengan su número de empleado vinculado en Ajustes y su puesto registrado en Plantilla."
              : "Esta vista aplica únicamente para Analistas de Reclutamiento y su Coordinador."
          }
        />
      </Card>
    )
  }

  const esSuPropioPerfil = Boolean(userIdActivo && userIdActivo === user?.id)
  const puedeSolicitar = !esCoordinador && esSuPropioPerfil
  const puedeResponderExamen = esSuPropioPerfil

  const contenidoPrincipal = (
    <div className="space-y-4">
      {apartadoActivo !== "catalogo" && usuarioActivo && (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {esCoordinador ? (
                <Select value={usuarioActivo.user_id} onValueChange={id => { setUsuarioElegido(id); setVerEvaluacion(false) }}>
                  <SelectTrigger aria-label="Seleccionar integrante" size="sm" className="w-full sm:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {datos.usuarios.map(u => {
                      const sol = datos.evaluaciones.filter(ev => ev.user_id === u.user_id && ev.solicitud_revision).length
                      const nombre = nombrePropio(nombreUsuarioPerfil(u))
                      const sufijoSol = sol > 0 ? ` (${sol})` : ""
                      return (
                        <SelectItem key={u.user_id} value={u.user_id}>
                          {`${nombre}${sufijoSol}`}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              ) : (
                <h2 className="text-heading-md text-foreground">
                  {nombrePropio(nombreUsuarioPerfil(usuarioActivo))}
                </h2>
              )}

              {usuarioActivo.puesto && (
                <p className="text-body-sm text-muted-foreground">
                  {nombrePropio(usuarioActivo.puesto)}
                </p>
              )}
            </div>

            <IluoRana className="self-start sm:self-auto" />
          </div>
      )}

      {/* La ficha va junto a las vistas y no junto al selector: así empieza a la altura de las tarjetas. */}
      <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
      {enEvaluacion && (
        <EvaluacionDetalle
          onVolver={() => setVerEvaluacion(false)}
          preguntas={datos.preguntas}
          respuestas={respuestasMap}
          esCoordinador={esCoordinador}
          puedeResponder={puedeResponderExamen}
          mostrarClave={esCoordinador && !esSuPropioPerfil}
          onResponder={manejarResponderPregunta}
        />
      )}

      {apartadoActivo === "avance" && !enEvaluacion && (
        <div className="space-y-4">
          {mostrarEvaluacion && (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <SectionTitle as="h3" count={`${examen.respondidas}/${examen.total}`}>Evaluación</SectionTitle>
                    <p className="text-body-sm text-muted-foreground">
                      {examen.respondidas === examen.total
                        ? `Aciertos: ${examen.correctas} de ${examen.total} (${examen.porcentaje}%).`
                        : puedeResponderExamen
                          ? "Responde las preguntas de tu etapa; cada una muestra su referencia al contestar."
                          : "Aún no termina de responder su evaluación."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant={puedeResponderExamen && examen.respondidas < examen.total ? "default" : "outline"}
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => { setProcesoAbiertoId(null); setVerEvaluacion(true) }}
                  >
                    <ClipboardPenLine aria-hidden="true" />
                    {!puedeResponderExamen || examen.respondidas === examen.total
                      ? "Ver respuestas"
                      : examen.respondidas > 0 ? "Continuar" : "Responder"}
                  </Button>
                </div>
              </CardHeader>
            </Card>
          )}

          <PlanEtapasVista
            procesos={procesosAplicables}
            evaluaciones={evaluacionesMap}
            cortes={cortesMap}
            etapaActual={resumen.etapa}
            esCoordinador={esCoordinador}
            onAbrirProceso={p => setProcesoAbiertoId(p.id)}
            onGuardarCorte={manejarGuardarCorte}
          />
        </div>
      )}

      {apartadoActivo === "guia" && (
        <AutorizacionesVista lineasRojas={datos.lineasRojas} pruebas={datos.pruebas} />
      )}

      {apartadoActivo === "catalogo" && esCoordinador && (
        <CatalogoVista
          procesos={datos.procesos}
          preguntas={datos.preguntas}
          lineasRojas={datos.lineasRojas}
          pruebas={datos.pruebas}
          onGuardarProceso={manejarGuardarProceso}
          onEliminarProceso={manejarEliminarProceso}
          onGuardarPregunta={manejarGuardarPregunta}
          onEliminarPregunta={manejarEliminarPregunta}
          onGuardarLineaRoja={manejarGuardarLineaRoja}
          onEliminarLineaRoja={manejarEliminarLineaRoja}
          onGuardarPrueba={manejarGuardarPrueba}
          onEliminarPrueba={manejarEliminarPrueba}
        />
      )}
      </div>

      <ProcesoPanel
        proceso={procesoAbierto}
        evaluacion={procesoAbierto ? (evaluacionesMap.get(procesoAbierto.id) ?? null) : null}
        etapaActual={resumen.etapa}
        open={procesoAbierto !== null}
        esCoordinador={esCoordinador}
        puedeSolicitar={puedeSolicitar}
        onClose={() => setProcesoAbiertoId(null)}
        onGuardarEvaluacion={manejarGuardarEvaluacion}
        onSolicitarRevision={manejarSolicitarRevision}
      />
      </div>
    </div>
  )

  return (
    <SectionNavLayout
      label="Apartados de Perfil"
      items={apartados}
      value={apartadoActivo}
      onValueChange={next => {
        setApartado(next)
        setVerEvaluacion(false)
        if (next !== "avance") setProcesoAbiertoId(null)
      }}
    >
      {contenidoPrincipal}
    </SectionNavLayout>
  )
}
