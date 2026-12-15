"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  CalendarCheck2,
  ClipboardCheck,
  ClipboardPenLine,
  Clock3,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Progress } from "@/components/ui/progress"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { SectionTitle } from "@/components/ui/section-title"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SkeletonList } from "@/components/ui/skeleton"
import { SummaryStrip, type SummaryItem } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Pista } from "@/components/ui/tooltip"
import { formatFechaCorta } from "@/lib/fechas"
import { useRole, useUser } from "@/lib/hooks"
import { notify } from "@/lib/notify"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import {
  BLOQUES_ORDEN,
  ETIQUETA_BLOQUE,
  INFO_NIVEL,
  calcularResumenPerfil,
  cumpleMeta,
  etiquetaEtapaActual,
  metaParaEtapa,
  nombreUsuarioPerfil,
  permisoDeProceso,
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
  limpiarRespuestasIluo,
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

type Apartado = "matriz" | "plan" | "evaluacion" | "autorizaciones" | "catalogo"
type FiltroMatriz = "todos" | "pendientes" | "solicitudes" | "autonomos"

const CACHE_KEY = "reclutamiento.perfil.datos.v2"

export function PerfilPage() {
  const { user } = useUser()
  const { role } = useRole()
  const esCoordinador = role === "dev"

  const [datos, setDatos] = useState<DatosPerfilPagina | null>(() => recordado<DatosPerfilPagina>(CACHE_KEY))
  const [error, setError] = useState<string | null>(null)
  const [apartado, setApartado] = useRecordado<Apartado>("perfil.apartado", "matriz")
  const [usuarioElegido, setUsuarioElegido] = useRecordado<string>("perfil.usuario", "")
  const [filtroMatriz, setFiltroMatriz] = useState<FiltroMatriz>("todos")
  const [procesoAbiertoId, setProcesoAbiertoId] = useState<string | null>(null)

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

  const apartados = useMemo<SectionNavItem<Apartado>[]>(() => {
    const base: SectionNavItem<Apartado>[] = [
      { id: "autorizaciones", label: "Autorizaciones", icon: ShieldCheck },
      { id: "evaluacion", label: "Evaluación", icon: ClipboardPenLine },
      { id: "matriz", label: "Matriz ILUO", icon: ClipboardCheck, count: resumen.solicitudesPendientes },
      { id: "plan", label: "Plan 30-60-90", icon: CalendarCheck2 },
    ]
    if (esCoordinador) {
      base.push({ id: "catalogo", label: "Catálogo", icon: SlidersHorizontal })
    }
    return base
  }, [esCoordinador, resumen.solicitudesPendientes])

  const apartadoActivo: Apartado = !esCoordinador && apartado === "catalogo" ? "matriz" : apartado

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

  async function manejarReiniciarExamen(preguntaIds: string[]) {
    if (!userIdActivo) return
    try {
      await limpiarRespuestasIluo(userIdActivo, preguntaIds)
      notify.success("Respuestas reiniciadas")
      await cargar()
    } catch (err) {
      notify.error("No se pudieron reiniciar las respuestas", {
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

  const summaryItems: SummaryItem[] = [
    {
      label: "En meta de etapa",
      value: resumen.cumplidos,
      detail: `${resumen.porcentaje}% de ${resumen.total} procesos`,
      tone: resumen.porcentaje >= 80 ? "text-success" : undefined,
    },
    {
      label: "Sin autorización",
      value: resumen.sinAutorizacion,
      detail: "Nivel U u O (autónomo)",
      tone: resumen.sinAutorizacion > 0 ? "text-success" : undefined,
    },
    {
      label: "Con autorización",
      value: resumen.conAutorizacion,
      detail: `Nivel L · ${resumen.enInduccionOSinEvaluar} en inducción`,
      tone: resumen.conAutorizacion > 0 ? "text-warning-deep" : undefined,
    },
    {
      label: "Por revisar",
      value: resumen.solicitudesPendientes,
      detail: resumen.solicitudesPendientes > 0 ? "Solicitudes del analista" : "Sin solicitudes abiertas",
      tone: resumen.solicitudesPendientes > 0 ? "text-primary-text" : undefined,
    },
  ]

  const procesosFiltrados = procesosAplicables.filter(proceso => {
    const ev = evaluacionesMap.get(proceso.id)
    if (filtroMatriz === "solicitudes") return Boolean(ev?.solicitud_revision)
    if (filtroMatriz === "pendientes") return !cumpleMeta(ev?.nivel, metaParaEtapa(proceso, resumen.etapa))
    if (filtroMatriz === "autonomos") {
      const permiso = permisoDeProceso(proceso, ev?.nivel)
      return permiso.tipo === "sin_autorizacion" || permiso.tipo === "entrena"
    }
    return true
  })

  const bloquesVisibles = BLOQUES_ORDEN
    .map(bloque => ({
      bloque,
      items: procesosFiltrados.filter(p => p.bloque === bloque),
    }))
    .filter(grupo => grupo.items.length > 0)

  const esSuPropioPerfil = Boolean(userIdActivo && userIdActivo === user?.id)
  const puedeSolicitar = !esCoordinador && esSuPropioPerfil
  const puedeResponderExamen = esSuPropioPerfil

  const contenidoPrincipal = (
    <div className="space-y-4">
      {apartadoActivo !== "catalogo" && usuarioActivo && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {esCoordinador ? (
                <Select value={usuarioActivo.user_id} onValueChange={setUsuarioElegido}>
                  <SelectTrigger aria-label="Seleccionar integrante" size="sm" className="w-full sm:w-64">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {datos.usuarios.map(u => {
                      const sol = datos.evaluaciones.filter(ev => ev.user_id === u.user_id && ev.solicitud_revision).length
                      const nombre = nombrePropio(nombreUsuarioPerfil(u))
                      const num = u.numero_empleado ? ` · #${u.numero_empleado}` : ""
                      const sufijoSol = sol > 0 ? ` (${sol})` : ""
                      return (
                        <SelectItem key={u.user_id} value={u.user_id}>
                          {`${nombre}${num}${sufijoSol}`}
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

              <p className="text-body-sm text-muted-foreground">
                {[
                  usuarioActivo.numero_empleado,
                  usuarioActivo.puesto ? nombrePropio(usuarioActivo.puesto) : "Sin puesto en Plantilla",
                ].filter(Boolean).join(" · ")}
              </p>
            </div>

            <Badge variant={resumen.etapa === "consolidado" ? "success" : "info"} size="sm" className="self-start sm:self-auto">
              {etiquetaEtapaActual(resumen.etapa, resumen.dias)}
            </Badge>
          </div>

          <SummaryStrip
            items={summaryItems}
            header={
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-body-sm">
                  <span className="text-muted-foreground">
                    {usuarioActivo.fecha_ingreso
                      ? `Ingreso en Plantilla: ${formatFechaCorta(usuarioActivo.fecha_ingreso)} · Meta del periodo actual`
                      : usuarioActivo.numero_empleado
                        ? "El empleado vinculado no tiene fecha de ingreso capturada en Plantilla"
                        : "Vincula el número de empleado de esta cuenta en Ajustes para cargar su puesto y fecha de ingreso"}
                  </span>
                  <span className="font-medium text-foreground">{resumen.porcentaje}%</span>
                </div>
                <Progress value={resumen.porcentaje} aria-label={`Avance de etapa: ${resumen.porcentaje}%`} />
              </div>
            }
          />
        </>
      )}

      {apartadoActivo === "matriz" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Select value={filtroMatriz} onValueChange={v => setFiltroMatriz(v as FiltroMatriz)}>
              <SelectTrigger aria-label="Filtrar procesos" size="sm" className="w-full sm:w-60">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los procesos ({procesosAplicables.length})</SelectItem>
                <SelectItem value="solicitudes">Con solicitud de revisión ({resumen.solicitudesPendientes})</SelectItem>
                <SelectItem value="pendientes">Pendientes de meta ({resumen.total - resumen.cumplidos})</SelectItem>
                <SelectItem value="autonomos">Sin autorización ({resumen.sinAutorizacion})</SelectItem>
              </SelectContent>
            </Select>

            <p className="text-body-sm text-muted-foreground">
              {esCoordinador
                ? "Toca un proceso para calificar nivel I, L, U u O."
                : "Toca un proceso para ver detalle o solicitar revisión."}
            </p>
          </div>

          {bloquesVisibles.length === 0 ? (
            <Card>
              <EmptyState
                title="No hay procesos con este filtro"
                description="Cambia el filtro superior para ver el resto de los procesos del perfil."
                action={
                  <Button type="button" variant="outline" size="sm" onClick={() => setFiltroMatriz("todos")}>
                    Ver todos
                  </Button>
                }
              />
            </Card>
          ) : (
            bloquesVisibles.map(({ bloque, items }) => {
              const cumplidosBloque = items.filter(p => cumpleMeta(evaluacionesMap.get(p.id)?.nivel, metaParaEtapa(p, resumen.etapa))).length
              return (
                <Card key={bloque} className="overflow-hidden">
                  <CardHeader divided>
                    <SectionTitle as="h3" count={`${cumplidosBloque}/${items.length}`}>
                      {ETIQUETA_BLOQUE[bloque]}
                    </SectionTitle>
                  </CardHeader>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Proceso</TableHead>
                        <TableHead className="hidden w-20 sm:table-cell">Meta</TableHead>
                        <TableHead className="hidden w-24 sm:table-cell">Nivel</TableHead>
                        <TableHead className="w-36 sm:w-44">Permiso</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.length === 0 ? (
                        <TableEmptyRow colSpan={4}>Sin procesos en este bloque.</TableEmptyRow>
                      ) : (
                        items.map(proceso => {
                          const ev = evaluacionesMap.get(proceso.id) ?? null
                          const nivel = ev?.nivel ?? null
                          const meta = metaParaEtapa(proceso, resumen.etapa)
                          const permiso = permisoDeProceso(proceso, nivel)
                          const abierto = procesoAbiertoId === proceso.id
                          return (
                            <TableRow
                              key={proceso.id}
                              onClick={() => setProcesoAbiertoId(proceso.id)}
                              className={abierto ? "cursor-pointer bg-row-hover" : "cursor-pointer"}
                            >
                              <TableCell>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-foreground">{proceso.nombre}</span>
                                  {ev?.solicitud_revision && (
                                    <Badge variant="warning" size="sm" icon={Clock3}>Revisión</Badge>
                                  )}
                                </div>
                                {proceso.descripcion && (
                                  <span className="mt-0.5 block line-clamp-1 text-body-sm text-muted-foreground">
                                    {proceso.descripcion}
                                  </span>
                                )}
                                <span className="mt-1 block text-body-sm text-muted-foreground sm:hidden">
                                  {`Meta ${meta} · Nivel: ${nivel ?? "Sin evaluar"}`}
                                </span>
                              </TableCell>
                              <TableCell className="hidden whitespace-nowrap sm:table-cell">
                                <Pista texto={`D30: ${proceso.meta_30} · D60: ${proceso.meta_60} · D90: ${proceso.meta_90}`}>
                                  <span className="inline-block font-medium text-muted-foreground">{meta}</span>
                                </Pista>
                              </TableCell>
                              <TableCell className="hidden whitespace-nowrap sm:table-cell">
                                {nivel ? (
                                  <Badge variant={INFO_NIVEL[nivel].badgeVariant} size="sm">
                                    {nivel}
                                  </Badge>
                                ) : (
                                  <span className="text-body-sm text-muted-foreground">Sin evaluar</span>
                                )}
                              </TableCell>
                              <TableCell className="whitespace-nowrap">
                                <Badge variant={permiso.variant} size="sm">
                                  {permiso.etiqueta}
                                </Badge>
                              </TableCell>
                            </TableRow>
                          )
                        })
                      )}
                    </TableBody>
                  </Table>
                </Card>
              )
            })
          )}
        </div>
      )}

      {apartadoActivo === "plan" && (
        <PlanEtapasVista
          procesos={procesosAplicables}
          evaluaciones={evaluacionesMap}
          cortes={cortesMap}
          etapaActual={resumen.etapa}
          esCoordinador={esCoordinador}
          onAbrirProceso={p => setProcesoAbiertoId(p.id)}
          onGuardarCorte={manejarGuardarCorte}
        />
      )}

      {apartadoActivo === "evaluacion" && (
        <EvaluacionVista
          preguntas={datos.preguntas}
          respuestas={respuestasMap}
          esCoordinador={esCoordinador}
          puedeResponder={puedeResponderExamen}
          mostrarClave={esCoordinador && !esSuPropioPerfil}
          onResponder={manejarResponderPregunta}
          onReiniciar={manejarReiniciarExamen}
        />
      )}

      {apartadoActivo === "autorizaciones" && (
        <AutorizacionesVista
          procesos={procesosAplicables}
          evaluaciones={evaluacionesMap}
          lineasRojas={datos.lineasRojas}
          pruebas={datos.pruebas}
          reglasOperativas={datos.reglasOperativas}
          onAbrirProceso={p => setProcesoAbiertoId(p.id)}
        />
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
  )

  return (
    <div className="flex min-w-0 items-start">
      <div className="min-w-0 flex-1">
        <SectionNavLayout
          label="Apartados de Perfil"
          items={apartados}
          value={apartadoActivo}
          onValueChange={next => {
            setApartado(next)
            if (next === "catalogo" || next === "evaluacion") setProcesoAbiertoId(null)
          }}
        >
          {contenidoPrincipal}
        </SectionNavLayout>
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
  )
}
