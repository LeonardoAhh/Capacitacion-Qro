"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Calendar, ClipboardList, Megaphone, UserCheck, UserMinus, UserPlus, UserRound, UserSearch } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { EmployeeCell } from "@/components/ui/employee-cell"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { FilterBar, SINGLE_FILTER_OPERATORS, type Filter, type FilterFieldDef } from "@/components/ui/filter-token-bar"
import { SectionNavFiltros, SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { SkeletonList } from "@/components/ui/skeleton"
import { SummaryStrip } from "@/components/ui/summary-strip"
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { TabsBar, TabsToolbarProvider } from "@/components/ui/tabs-toolbar"
import { formatFechaCorta, hoyISO } from "@/lib/fechas"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { cargarIndicadores } from "@/lib/reclutamiento/indicadores-datos"
import { calcularIndicadores, eficienciaDeBaja, SIN_RECLUTADOR, type Ingreso, type Meta } from "@/lib/reclutamiento/indicadores"
import { useParametrosReclutamiento, type ParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import { formatMes } from "@/lib/reclutamiento/reporte-diario"
import type { Reclutador } from "@/lib/reclutamiento/reclutadores"
import { cn } from "@/lib/utils"
import type { Candidato } from "@/lib/reclutamiento/candidatos"
import { cargarCandidatos } from "@/lib/reclutamiento/candidatos-datos"
import { CandidatosPorReclutador, PautaSemanal } from "./candidatos-indicadores"
import { calcularPerfilPuesto, cargarPerfilesDelSemestre, META_PERFIL_PUESTO, semestreDelMes, type PerfilIngreso } from "@/lib/reclutamiento/perfil-puesto-indicador"
import { recordado, recordar, useRecordado } from "@/lib/reclutamiento/memoria"
import { useContextoAsistente } from "@/lib/asistente/contexto-pantalla"

type Apartado = "contrataciones" | "retencion" | "bajas" | "candidatos" | "pauta" | "perfil"

const APARTADOS: readonly SectionNavItem<Apartado>[] = [
  { id: "contrataciones", label: "Contrataciones", icon: UserPlus },
  { id: "perfil", label: "Perfil de puesto", icon: ClipboardList },
  { id: "retencion", label: "Retención", icon: UserCheck },
  { id: "bajas", label: "Bajas", icon: UserMinus },
  { id: "candidatos", label: "Candidatos", icon: UserSearch },
  { id: "pauta", label: "Pauta", icon: Megaphone },
]

/** Meses que se pueden elegir: del actual hacia atrás. */
const MESES_ELEGIBLES = 24

function ultimosMeses(hoy: string): string[] {
  const [anio, mes] = hoy.split("-").map(Number)
  return Array.from({ length: MESES_ELEGIBLES }, (_, i) => {
    const fecha = new Date(anio, mes - 1 - i, 1)
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`
  })
}

/** Verde si alcanza la meta, ámbar si no; sin meta, texto normal. */
const tonoMeta = (valor: number, meta: number | null | undefined) =>
  meta === null || meta === undefined ? "text-foreground" : valor >= meta ? "text-success" : "text-warning-deep"

/**
 * Indicadores del reclutador: contrataciones del mes por reclutador y semana contra la meta,
 * retención y permanencia de quienes ingresaron en el mes, y el detalle de sus bajas.
 */
/** En celular no caben las columnas de semana: van en una línea debajo del nombre, con el mismo tono. */
function SemanasEnCelular({ semanas }: { semanas: { semana: number; valor: number; tono: string }[] }) {
  return (
    <span className="mt-0.5 block text-body-sm font-normal normal-case tracking-normal text-muted-foreground sm:hidden">
      {semanas.map((s, i) => (
        <span key={s.semana} className="whitespace-nowrap">
          Sem {s.semana} <span className={s.tono}>{s.valor || "-"}</span>{i < semanas.length - 1 && " · "}
        </span>
      ))}
    </span>
  )
}

export function IndicadoresPage() {
  const hoy = hoyISO()
  const meses = useMemo(() => ultimosMeses(hoy), [hoy])
  const [mes, setMes] = useRecordado("indicadores.mes", meses[0])
  const [filtros, setFiltros] = useRecordado<Filter[]>("indicadores.filtros", [])
  const [datos, setDatos] = useState<{ ingresos: Ingreso[]; reclutadores: Reclutador[]; metas: Meta[] } | null>(() => recordado(`indicadores:${mes}`))
  const [error, setError] = useState<string | null>(null)
  const [apartado, setApartado] = useRecordado<Apartado>("indicadores.apartado", "contrataciones")
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null)
  // Metas de Pauta y retención favorable: parametros_reclutamiento.
  const { parametros, error: errorParametros } = useParametrosReclutamiento()
  // Candidatos de todos los meses: se cargan una vez y cada apartado filtra el mes.
  const [candidatos, setCandidatos] = useState<Candidato[] | null>(() => recordado("candidatos"))
  const [errorCandidatos, setErrorCandidatos] = useState<string | null>(null)
  const enCandidatos = apartado === "candidatos" || apartado === "pauta"

  const cargar = useCallback(async () => {
    // Otro mes: lo último leído de ese mes, o el esqueleto si es la primera vez.
    setDatos(recordado(`indicadores:${mes}`))
    try {
      setDatos(recordar(`indicadores:${mes}`, await cargarIndicadores(mes)))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los indicadores"))
    }
  }, [mes])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const cargarDeCandidatos = useCallback(async () => {
    try {
      setCandidatos(recordar("candidatos", await cargarCandidatos()))
      setErrorCandidatos(null)
    } catch (err) {
      setErrorCandidatos(describeSupabaseError(err, "No se pudieron cargar los candidatos"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { if (enCandidatos && !candidatos) void cargarDeCandidatos() }, [enCandidatos, candidatos, cargarDeCandidatos])

  const soloReclutador = filtros.find(f => f.field === "reclutador")?.values[0] ?? null
  useContextoAsistente("indicadores", {
    "Mes de Indicadores": formatMes(mes),
    "Apartado": APARTADOS.find(a => a.id === apartado)?.label,
    "Reclutador filtrado": soloReclutador ? datos?.reclutadores.find(r => r.id === soloReclutador)?.nombre : null,
  })
  const campos = useMemo<FilterFieldDef[]>(() => [
    { id: "mes", label: "Mes", icon: <Calendar className="size-3.5" aria-hidden="true" />, operators: SINGLE_FILTER_OPERATORS,
      options: meses.map(m => ({ value: m, label: formatMes(m) })) },
    { id: "reclutador", label: "Reclutador", icon: <UserRound className="size-3.5" aria-hidden="true" />, operators: SINGLE_FILTER_OPERATORS,
      options: [
        ...(datos?.reclutadores ?? []).filter(r => r.en_metricas).map(r => ({ value: r.id, label: r.nombre_corto })),
        { value: SIN_RECLUTADOR, label: "Sin reclutador" },
      ] },
  ], [meses, datos])
  const valorFiltros = useMemo<Filter[]>(() => [
    { id: "mes", field: "mes", operator: "is", values: [mes], locked: true },
    ...filtros,
  ], [mes, filtros])

  const ind = useMemo(
    () => datos && calcularIndicadores(datos.ingresos, datos.reclutadores, datos.metas, mes, soloReclutador),
    [datos, mes, soloReclutador],
  )

  const filtrosBarra = (
    <FilterBar fields={campos} value={valorFiltros} onChange={next => {
      const elegido = next.find(f => f.field === "mes")?.values[0]
      if (elegido && elegido !== mes) setMes(elegido)
      setFiltros(next.filter(f => f.field !== "mes"))
    }} />
  )

  // Como Indicadores de Seguridad: apartados en la navegación interna y una sección a la vez; los
  // filtros van en la barra y valen para los tres.
  return (
    <TabsToolbarProvider value={toolbar}>
      <SectionNavLayout label="Apartados de indicadores" items={APARTADOS} value={apartado} onValueChange={setApartado}>
        {/* En celular, Filtros va en el renglón del select de apartado. */}
        <TabsBar slotRef={setToolbar}><SectionNavFiltros>{filtrosBarra}</SectionNavFiltros></TabsBar>
        {errorParametros ? (
          <ErrorState fullScreen={false} title="No se pudieron cargar los parámetros" description={errorParametros} />
        ) : !parametros ? (
          <SkeletonList label="Cargando indicadores" />
        ) : enCandidatos ? (
          errorCandidatos ? (
            <ErrorState fullScreen={false} title="No se pudieron cargar los candidatos" description={errorCandidatos} primaryAction={{ label: "Reintentar", onClick: () => void cargarDeCandidatos() }} />
          ) : !candidatos || !datos ? (
            <SkeletonList label="Cargando candidatos" />
          ) : apartado === "candidatos" ? (
            <CandidatosPorReclutador candidatos={candidatos} reclutadores={datos.reclutadores} mes={mes} soloReclutador={soloReclutador} />
          ) : (
            <PautaSemanal candidatos={candidatos} mes={mes} soloReclutador={soloReclutador}
              nombreReclutador={datos.reclutadores.find(r => r.id === soloReclutador)?.nombre ?? null} parametros={parametros} />
          )
        ) : apartado === "perfil" ? (
          !datos ? <SkeletonList label="Cargando indicadores" />
            : <PerfilPuestoSemestral key={semestreDelMes(mes).periodo} mes={mes} reclutadores={datos.reclutadores} soloReclutador={soloReclutador} />
        ) : error ? (
          <ErrorState fullScreen={false} title="No se pudieron cargar los indicadores" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
        ) : !ind ? (
          <SkeletonList label="Cargando indicadores" />
        ) : ind.totalIngresos === 0 ? (
          <EmptyState ilustracion="credencial" title={`Sin contrataciones en ${formatMes(mes)}`} description="Elige otro mes o revisa que los empleados tengan fecha de ingreso y reclutador." />
        ) : apartado === "contrataciones" ? (
          <Contrataciones ind={ind} mes={mes} soloReclutador={soloReclutador} />
        ) : apartado === "retencion" ? (
          <Retencion ind={ind} favorable={parametros.retencion_favorable} />
        ) : (
          <Bajas ind={ind} mes={mes} parametros={parametros} />
        )}
      </SectionNavLayout>
    </TabsToolbarProvider>
  )
}

type Calculo = ReturnType<typeof calcularIndicadores>

function Contrataciones({ ind, mes, soloReclutador }: { ind: Calculo; mes: string; soloReclutador: string | null }) {
  const diferencia = ind.totalIngresos - ind.totalMesAnterior
  const metaMensual = ind.meta?.meta_mensual
  const metaSemanal = ind.meta?.meta_semanal
  // Metas de equipo: la individual por cuantos reclutadores aparecen (sin contar "Sin reclutador").
  const conMeta = ind.reclutadores.filter(r => r.id !== SIN_RECLUTADOR).length
  const semanas = `${ind.semanas.length} ${ind.semanas.length === 1 ? "semana con ingresos" : "semanas con ingresos"}`

  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Contrataciones", value: ind.totalIngresos,
          detail: diferencia === 0 ? "Igual que el mes anterior" : `${ind.totalMesAnterior} el mes anterior`,
          cambio: diferencia === 0 ? undefined : { texto: String(Math.abs(diferencia)), sube: diferencia > 0, favorable: diferencia > 0, contra: "el mes anterior" } },
        { label: "Promedio semanal", value: ind.promedioSemanal, detail: metaSemanal != null ? `Meta ${metaSemanal} · ${semanas}` : semanas },
        { label: "Más contrataciones", value: ind.lideres[0]?.ingresos ?? 0, detail: ind.lideres.map(l => nombrePropio(l.nombre)).join(", ") || "Sin reclutador asignado" },
        { label: "En meta", value: ind.enMeta,
          detail: metaMensual !== undefined ? `de ${conMeta} con ${metaMensual} o más al mes` : "Sin meta registrada",
          tone: metaMensual !== undefined && conMeta > 0 ? (ind.enMeta === conMeta ? "text-success" : "text-warning-deep") : undefined },
      ]} />

      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Contrataciones de {formatMes(mes)} por reclutador y semana</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Reclutador</TableHead>
              {ind.semanas.map(s => <TableHead key={s.semana} scope="col" className="hidden text-right sm:table-cell">Sem {s.semana}</TableHead>)}
              <TableHead scope="col" className="w-24 text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ind.reclutadores.map(r => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="block truncate text-label-sm text-foreground">{nombrePropio(r.nombre)}</span>
                  <SemanasEnCelular semanas={ind.semanas.map(s => {
                    const valor = s.porReclutador[r.id] ?? 0
                    return { semana: s.semana, valor, tono: valor ? tonoMeta(valor, metaSemanal) : "text-muted-foreground" }
                  })} />
                </TableCell>
                {ind.semanas.map(s => {
                  const valor = s.porReclutador[r.id] ?? 0
                  return <TableCell key={s.semana} className={cn("hidden text-right sm:table-cell", valor ? tonoMeta(valor, metaSemanal) : "text-muted-foreground")}>{valor || "-"}</TableCell>
                })}
                <TableCell className={cn("text-right", r.id === SIN_RECLUTADOR ? "text-foreground" : tonoMeta(r.ingresos, metaMensual))}>{r.ingresos}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          {!soloReclutador && ind.reclutadores.length > 1 && (
            <TableFooter>
              <TableRow>
                <TableHead scope="row" className="text-label-sm text-foreground">
                  Total semanal
                  <SemanasEnCelular semanas={ind.semanas.map(s => ({
                    semana: s.semana, valor: s.total, tono: tonoMeta(s.total, metaSemanal != null ? metaSemanal * conMeta : null),
                  }))} />
                </TableHead>
                {ind.semanas.map(s => (
                  <TableCell key={s.semana} className={cn("hidden text-right sm:table-cell", tonoMeta(s.total, metaSemanal != null ? metaSemanal * conMeta : null))}>{s.total}</TableCell>
                ))}
                <TableCell className={cn("text-right", tonoMeta(ind.totalIngresos, metaMensual !== undefined ? metaMensual * conMeta : null))}>{ind.totalIngresos}</TableCell>
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </Card>
    </div>
  )
}

function Retencion({ ind, favorable }: { ind: Calculo; favorable: number }) {
  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Contrataciones", value: ind.totalIngresos, detail: "Ingresaron en el mes" },
        { label: "Bajas", value: ind.totalBajas, detail: "De quienes ingresaron en el mes" },
        { label: "Siguen activos", value: ind.retencion ?? 0, detail: "% de los que ingresaron",
          tone: ind.retencion === null ? undefined : ind.retencion >= favorable ? "text-success" : "text-warning-deep" },
        { label: "Permanencia", value: ind.diasPromedio, detail: "Días promedio antes de la baja" },
      ]} />

      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Contrataciones, bajas y retención por reclutador</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Reclutador</TableHead>
              <TableHead scope="col" className="hidden w-32 text-right sm:table-cell">Contrataciones</TableHead>
              <TableHead scope="col" className="w-20 text-right">Bajas</TableHead>
              <TableHead scope="col" className="w-36 text-right">Retención</TableHead>
              <TableHead scope="col" className="hidden w-32 text-right md:table-cell">Días promedio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ind.reclutadores.map(r => (
              <TableRow key={r.id}>
                <TableCell className="text-label-sm text-foreground">{nombrePropio(r.nombre)}</TableCell>
                <TableCell className="hidden text-right sm:table-cell">{r.ingresos}</TableCell>
                <TableCell className="text-right">{r.bajas}</TableCell>
                <TableCell className="text-right">
                  {r.retencion === null ? "-" : (
                    <Badge variant={r.retencion >= favorable ? "success" : "warning"} size="sm">
                      {r.retencion}% · {r.retencion >= favorable ? "Favorable" : "Atención"}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="hidden text-right md:table-cell">{r.bajas ? r.diasPromedio : "-"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}

/**
 * Perfil de Puesto del semestre de desempeño (DIC-MAY / JUN-NOV) que contiene el mes elegido: promedio
 * de cumplimiento de los perfiles capturados de quienes ingresaron en él, contra la meta de 70%.
 */
function PerfilPuestoSemestral({ mes, reclutadores, soloReclutador }: { mes: string; reclutadores: Reclutador[]; soloReclutador: string | null }) {
  const semestre = semestreDelMes(mes)
  const [ingresos, setIngresos] = useState<PerfilIngreso[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setIngresos(await cargarPerfilesDelSemestre(semestre.desde, semestre.hasta))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los perfiles de puesto"))
    }
  }, [semestre.desde, semestre.hasta])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  const calculo = useMemo(() => ingresos && calcularPerfilPuesto(ingresos, reclutadores, soloReclutador), [ingresos, reclutadores, soloReclutador])

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar los perfiles de puesto" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
  if (!calculo) return <SkeletonList label="Cargando perfiles de puesto" />
  if (calculo.capturados === 0) {
    return <EmptyState ilustracion="credencial" title={`Sin perfiles de puesto en ${semestre.periodo}`} description="Aún no se captura el perfil de quienes ingresaron en este semestre." />
  }

  const tono = (valor: number | null) => valor === null ? "text-muted-foreground" : valor >= META_PERFIL_PUESTO ? "text-success" : "text-warning-deep"
  return (
    <div className="space-y-4">
      <SummaryStrip items={[
        { label: "Promedio general", value: calculo.promedio ?? 0, detail: `% de cumplimiento · Meta ${META_PERFIL_PUESTO}% · ${semestre.periodo}`, tone: tono(calculo.promedio) },
        { label: "Perfiles capturados", value: calculo.capturados, detail: `de ${calculo.ingresos} ingresos del semestre` },
      ]} />

      <Card className="min-w-0 overflow-hidden">
        <Table>
          <caption className="sr-only">Promedio del Perfil de Puesto por reclutador en {semestre.periodo}</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Reclutador</TableHead>
              <TableHead scope="col" className="hidden w-32 text-right sm:table-cell">Capturados</TableHead>
              <TableHead scope="col" className="w-36 text-right">Promedio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {calculo.porReclutador.map(r => (
              <TableRow key={r.id}>
                <TableCell className="text-label-sm text-foreground">{nombrePropio(r.nombre)}</TableCell>
                <TableCell className="hidden text-right sm:table-cell">{r.capturados} de {r.ingresos}</TableCell>
                <TableCell className="text-right">
                  {r.promedio === null ? "-" : (
                    <Badge variant={r.promedio >= META_PERFIL_PUESTO ? "success" : "warning"} size="sm">
                      {r.promedio}% · {r.promedio >= META_PERFIL_PUESTO ? "En meta" : "Bajo meta"}
                    </Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}

function Bajas({ ind, mes, parametros }: { ind: Calculo; mes: string; parametros: ParametrosReclutamiento }) {
  if (ind.bajas.length === 0) {
    return <EmptyState title="Sin bajas" description={`Nadie de quienes ingresaron en ${formatMes(mes)} se ha dado de baja.`} />
  }
  return (
    <Card className="min-w-0 overflow-hidden">
      <Table className="table-fixed">
        <caption className="sr-only">Bajas de quienes ingresaron en {formatMes(mes)}</caption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Empleado</TableHead>
            <TableHead scope="col" className="hidden w-36 sm:table-cell">Reclutador</TableHead>
            <TableHead scope="col" className="hidden w-32 md:table-cell">Ingreso</TableHead>
            <TableHead scope="col" className="w-32">Baja</TableHead>
            <TableHead scope="col" className="w-20 text-right">Días</TableHead>
            <TableHead scope="col" className="w-32 text-right">Eficiencia</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ind.bajas.map((b, index) => (
            <TableRow key={`${b.numero ?? b.nombre}-${index}`}>
              <TableCell><EmployeeCell numero={b.numero} nombre={b.nombre} hidden={[{ text: b.reclutador, from: "sm" }]} /></TableCell>
              <TableCell className="hidden truncate text-body-sm text-muted-foreground sm:table-cell">{nombrePropio(b.reclutador)}</TableCell>
              <TableCell className="hidden text-body-sm md:table-cell">{formatFechaCorta(b.fecha_ingreso)}</TableCell>
              <TableCell className="text-body-sm">{formatFechaCorta(b.fecha_baja!)}</TableCell>
              <TableCell className="text-right">{b.dias}</TableCell>
              <TableCell className="text-right">
                {(() => {
                  const eficiencia = eficienciaDeBaja(b.dias, parametros)
                  return <Badge variant={eficiencia.tono} size="sm">{eficiencia.valor}%</Badge>
                })()}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  )
}
