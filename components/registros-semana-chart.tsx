"use client"

import { createPortal } from "react-dom"
import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, type ReactNode } from "react"
import { Building2, CalendarDays, CalendarRange, Eye, Timer, Users } from "lucide-react"
import { AutoHeight } from "@/components/ui/auto-height"
import { FilterBar, type Filter, type FilterFieldDef, type FilterOption } from "@/components/ui/filter-token-bar"
import { SeriesLineChart } from "@/components/ui/line-chart"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  CHART_TOOLTIP_CLASS, ExpandablePanel, PanelEmpty, PanelError, PanelLegend,
  panelChartClass,
} from "@/components/dashboard-panel"
import { hoyISO, inicioMes, inicioSemanaNomina, semanaNomina, sumarDias, sumarMeses } from "@/lib/fechas"
import { cn } from "@/lib/utils"
import {
  usePrimerMesRegistros, useRegistrosSemana,
  type RegistrosEmpleado, type RegistrosPunto, type TipoPeriodo,
} from "@/lib/hooks/useRegistrosSemana"
import { capitalize, formatMonth, type RegistroPorDiaConfig } from "@/lib/plantilla/registros-por-dia"

type Vista = "departamentos" | "personal"

const VISTAS: readonly { value: Vista; label: string; glyph: ReactNode }[] = [
  { value: "departamentos", label: "Departamentos", glyph: <Building2 aria-hidden="true" /> },
  { value: "personal", label: "Personal", glyph: <Users aria-hidden="true" /> },
]

const PERIODOS: readonly { value: TipoPeriodo; label: string }[] = [
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mes" },
]

/** La paleta tiene 12 tonos: del decimotercer departamento en adelante se repite el tono con línea punteada. */
const CHART_HUES = 12
const lineColor = (index: number) => `hsl(var(--chart-${(index % CHART_HUES) + 1}))`
const isSecondary = (index: number) => index >= CHART_HUES


const formatFecha = (fecha: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-MX", { ...options, timeZone: "UTC" }).format(new Date(`${fecha}T00:00:00Z`)).replace(".", "")

/** Eje X: el día en vista Semana; la semana de nómina en vista Mes. */
const etiquetaPunto = (tipo: TipoPeriodo) => (punto: RegistrosPunto) => tipo === "semana"
  ? formatFecha(punto.desde, { weekday: "short", day: "numeric" })
  : `Sem ${semanaNomina(punto.clave).semana}`

/** Encabezado del tooltip: el día completo, o la semana con sus días dentro del mes. */
function tituloPunto(tipo: TipoPeriodo, punto: RegistrosPunto): string {
  if (tipo === "semana") return formatFecha(punto.desde, { weekday: "long", day: "numeric", month: "long" })
  const corta = (fecha: string) => formatFecha(fecha, { day: "numeric", month: "short" })
  const rango = punto.desde === punto.hasta ? corta(punto.desde) : `${corta(punto.desde)} a ${corta(punto.hasta)}`
  return `Semana ${semanaNomina(punto.clave).semana} · ${rango}`
}

/** "la semana 49" / "diciembre de 2026", para el aviso sin datos y lectores de pantalla. */
const textoPeriodo = (tipo: TipoPeriodo, inicio: string) => tipo === "semana"
  ? `la semana ${semanaNomina(inicio).semana}`
  : formatMonth(inicio.slice(0, 7)).toLowerCase()

function PuntoTooltip({ punto, departamentos, plural, tipo }: {
  punto: RegistrosPunto
  departamentos: readonly string[]
  plural: string
  tipo: TipoPeriodo
}) {
  const filas = departamentos
    .map((name, index) => ({ name, value: punto.valores[index] ?? 0, color: lineColor(index) }))
    .filter(entry => entry.value > 0)
    .sort((a, b) => b.value - a.value)
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <p className="mb-1.5 text-label-sm text-foreground">
        {tituloPunto(tipo, punto)}
      </p>
      {filas.length === 0 ? (
        <p className="text-muted-foreground">Sin {plural}</p>
      ) : (
        <ul className="space-y-1">
          {filas.map(entry => (
            <li key={entry.name} className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-sm" style={{ background: entry.color }} aria-hidden="true" />
                <span className="truncate">{entry.name}</span>
              </span>
              <span className="text-foreground">{entry.value}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Opciones de Semana o Mes, de la más reciente a la primera con registros (`primerMes`);
 * la elegida siempre aparece aunque quede fuera de ese rango.
 */
function opcionesPeriodo(tipo: TipoPeriodo, actual: string, elegido: string, primerMes: string | null): FilterOption[] {
  const desde = tipo === "semana" ? inicioSemanaNomina(`${primerMes ?? actual.slice(0, 7)}-01`) : `${primerMes ?? actual.slice(0, 7)}-01`
  const primero = elegido < desde ? elegido : desde
  const opciones: FilterOption[] = []
  for (let inicio = actual; inicio >= primero; inicio = tipo === "semana" ? sumarDias(inicio, -7) : sumarMeses(inicio, -1)) {
    if (tipo === "semana") {
      const { semana, anio } = semanaNomina(inicio)
      opciones.push({ value: inicio, label: `${semana} · ${anio}` })
    } else {
      opciones.push({ value: inicio, label: formatMonth(inicio.slice(0, 7)) })
    }
  }
  return opciones
}

function TablaPersonal({ empleados, plural, conMinutos }: { empleados: RegistrosEmpleado[]; plural: string; conMinutos?: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="w-10">#</TableHead>
            <TableHead scope="col">Empleado</TableHead>
            <TableHead scope="col">Departamento</TableHead>
            <TableHead scope="col" className="text-right">{capitalize(plural)}</TableHead>
            {conMinutos && <TableHead scope="col" className="text-right">Minutos</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {empleados.map(empleado => (
            <TableRow key={empleado.numero}>
              <TableCell className="tabular-nums text-muted-foreground">{empleado.posicion}</TableCell>
              <TableCell><span className="tabular-nums">{empleado.numero}</span> · {nombrePropio(empleado.nombre)}</TableCell>
              <TableCell className="text-muted-foreground">{nombrePropio(empleado.departamento)}</TableCell>
              <TableCell className="text-right tabular-nums">{empleado.cantidad}</TableCell>
              {conMinutos && <TableCell className="text-right tabular-nums">{empleado.minutos}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

/**
 * Registros por semana de nómina (jueves a miércoles) o por mes calendario (retardos, omisiones…):
 * top 10 departamentos por día o por semana, o todo el personal con registros.
 */
export default function RegistrosSemanaChart({ config, label }: { config: RegistroPorDiaConfig; label: string }) {
  const [actual] = useState(() => {
    const hoy = hoyISO()
    return { semana: inicioSemanaNomina(hoy), mes: inicioMes(hoy) }
  })
  const [tipo, setTipo] = useState<TipoPeriodo>("semana")
  const [inicios, setInicios] = useState(actual)
  const inicio = inicios[tipo]
  const [vista, setVista] = useState<Vista>("departamentos")
  const [puntoActivo, setPuntoActivo] = useState<RegistrosPunto | null>(null)
  const { loading, error, data, refresh } = useRegistrosSemana(config, tipo, inicio)
  const primerMes = usePrimerMesRegistros(config)
  const periodo = textoPeriodo(tipo, inicio)
  const unidad = tipo === "semana" ? "Semana" : "Mes"
  const estado = loading ? "cargando" : error ? "error" : !data || data.empleados.length === 0 ? "vacio" : vista
  const claveContenido = `${estado}-${tipo}-${inicio}`

  // Periodo y su valor son contexto obligatorio: tokens fijos sin + Filtrar (design.md, filter-token-bar).
  const campos: FilterFieldDef[] = [
    { id: "periodo", label: "Periodo", icon: <CalendarRange aria-hidden="true" />, operators: [], options: PERIODOS.map(item => ({ ...item })) },
    { id: "valor", label: unidad, icon: <CalendarDays aria-hidden="true" />, operators: [], options: opcionesPeriodo(tipo, actual[tipo], inicio, primerMes) },
  ]
  const totalRegistros = data ? data.empleados.reduce((sum, emp) => sum + emp.cantidad, 0) : 0
  const totalMinutos = data && config.conMinutos ? data.empleados.reduce((sum, emp) => sum + emp.minutos, 0) : 0
  const formatoConteo = (n: number) => `${n.toLocaleString("es-MX")} ${n === 1 ? config.singular : config.plural}`
  const sumaPunto = (punto: RegistrosPunto) => punto.valores.reduce((sum, v) => sum + (v ?? 0), 0)
  const hayDatos = !loading && !error && Boolean(data && data.empleados.length > 0)
  // Vista: solo con registros (sin ellos no hay nada que ver de otra forma).
  if (hayDatos) campos.push({ id: "vista", label: "Vista", icon: <Eye aria-hidden="true" />, operators: [], options: VISTAS.map(item => ({ ...item })) })
  const filtros: Filter[] = [
    { id: "periodo", field: "periodo", operator: "is", values: [tipo], locked: true },
    { id: "valor", field: "valor", operator: "is", values: [inicio], locked: true },
    ...(hayDatos ? [{ id: "vista", field: "vista", operator: "is", values: [vista], locked: true } satisfies Filter] : []),
  ]
  const activoVisible = vista === "departamentos" && hayDatos ? puntoActivo : null

  const kpiTitulo = activoVisible ? capitalize(tituloPunto(tipo, activoVisible)) : `Total en ${periodo}`
  const kpiValor = formatoConteo(activoVisible ? sumaPunto(activoVisible) : totalRegistros)
  const kpiDetalle = (() => {
    if (!data) return null
    if (activoVisible) {
      const deptsActivos = activoVisible.valores.filter(v => v > 0).length
      return deptsActivos === 0
        ? `Sin ${config.plural} registrados`
        : `${deptsActivos} ${deptsActivos === 1 ? "departamento" : "departamentos"} con ${config.plural}`
    }
    const partes = [
      `${data.empleados.length} ${data.empleados.length === 1 ? "empleado" : "empleados"}`,
      `${data.departamentos.length} ${data.departamentos.length === 1 ? "departamento" : "departamentos"}`,
      ...(config.conMinutos && totalMinutos > 0 ? [`${totalMinutos.toLocaleString("es-MX")} min`] : []),
    ]
    return partes.join(" · ")
  })()

  // Vista activa: carga, error, sin registros, tabla de personal o gráfica por departamento.
  const contenido = (expanded: boolean) => (
    <>
      {loading ? (
        <div role="status" aria-label={`Cargando ${config.plural}`} className={panelChartClass(expanded, "h-72")}>
          <span className="sr-only">Cargando {config.plural}…</span>
          <Skeleton className="h-full w-full rounded-xl" />
        </div>
      ) : error ? (
        <PanelError message={error} onRetry={refresh} />
      ) : !data || data.empleados.length === 0 ? (
        <PanelEmpty
          size="sm"
          icon={<Timer className="text-muted-foreground" aria-hidden="true" />}
          title={`Sin ${config.plural} en ${periodo}.`}
          hint={`Cambia ${tipo === "semana" ? "la semana" : "el mes"} para ver ${tipo === "semana" ? "otras" : "otros"}.`}
        />
      ) : vista === "personal" ? (
        <TablaPersonal empleados={data.empleados} plural={config.plural} conMinutos={config.conMinutos} />
      ) : (
        <>
          <SeriesLineChart<RegistrosPunto>
            data={data.puntos}
            getXLabel={etiquetaPunto(tipo)}
            ariaLabel={`${capitalize(config.plural)} por ${tipo === "semana" ? "día" : "semana"} en ${periodo}, en los ${data.departamentos.length} departamentos con más ${config.plural}`}
            allowDecimals={false}
            plotClassName={panelChartClass(expanded, "h-72 dense:h-60")}
            className={cn(expanded && "flex-1")}
            onActivePointChange={datum => setPuntoActivo(datum)}
            series={data.departamentos.map((nombre, index) => ({
              id: nombre,
              label: nombre,
              color: lineColor(index),
              getValue: punto => punto.valores[index] ?? 0,
              dashed: isSecondary(index),
              area: data.departamentos.length === 1,
              tip: data.departamentos.length === 1,
            }))}
            renderTooltip={punto => (
              <PuntoTooltip punto={punto} departamentos={data.departamentos} plural={config.plural} tipo={tipo} />
            )}
          />
          <PanelLegend items={data.departamentos.map((nombre, index) => ({ label: nombrePropio(nombre), color: lineColor(index), outline: isSecondary(index) }))} />
        </>
      )}
    </>
  )

  return (
    <ExpandablePanel
      hideTitle
      variant="band"
      label={label}
      headerActions={
        <FilterBar
          hideAdd
          aria-label={`Periodo de ${config.plural}`}
          fields={campos}
          value={filtros}
          onChange={next => {
            setPuntoActivo(null)
            const siguienteVista = next.find(filter => filter.field === "vista")?.values[0] as Vista | undefined
            if (siguienteVista && siguienteVista !== vista) { setVista(siguienteVista); return }
            const siguienteTipo = next.find(filter => filter.field === "periodo")?.values[0] as TipoPeriodo | undefined
            if (siguienteTipo && siguienteTipo !== tipo) { setTipo(siguienteTipo); return }
            const siguiente = next.find(filter => filter.field === "valor")?.values[0]
            if (siguiente && siguiente !== inicio) setInicios(previos => ({ ...previos, [tipo]: siguiente }))
          }}
        />
      }
    >
      {({ expanded, titleSlot }) => (
        <div className={cn("space-y-4", expanded && "flex min-h-0 flex-1 flex-col")}>
          {/* Título y cifra en la franja gris (una línea), también en cero: el indicador no pierde su nombre. */}
          {titleSlot && !loading && !error && createPortal(
            <p className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
              <span className="truncate text-label-sm text-muted-foreground">{kpiTitulo}</span>
              <span className="text-heading-md tabular-nums text-foreground">{kpiValor}</span>
            </p>,
            titleSlot,
          )}
          {hayDatos && (titleSlot ? (
            <p className="min-w-0 text-body-sm text-muted-foreground">{kpiDetalle}</p>
          ) : (
            <div className="min-w-0">
              <p className="text-body-sm text-muted-foreground">{kpiTitulo}</p>
              <p className="text-heading-lg tabular-nums text-foreground">{kpiValor}</p>
              {kpiDetalle && <p className="mt-0.5 text-body-sm text-muted-foreground">{kpiDetalle}</p>}
            </div>
          ))}

          {/* Al cambiar de vista, periodo o estado, el contenido entra con un fundido corto y la
              tarjeta crece o se encoge sin saltar (AutoHeight); ampliada ya ocupa todo el alto. */}
          {expanded ? (
            <div key={claveContenido} className="step-enter flex min-h-0 flex-1 flex-col space-y-4">
              {contenido(expanded)}
            </div>
          ) : (
            <AutoHeight>
              <div key={claveContenido} className="step-enter space-y-4">
                {contenido(expanded)}
              </div>
            </AutoHeight>
          )}
        </div>
      )}
    </ExpandablePanel>
  )
}
