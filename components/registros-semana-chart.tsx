"use client"
import { EmptyState } from "@/components/ui/empty-state"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { useState, type ReactNode } from "react"
import { BadgeCheck, Building2, CalendarDays, CalendarRange, Eye, Minus, Timer, TrendingDown, TrendingUp, Users } from "lucide-react"
import { AutoHeight } from "@/components/ui/auto-height"
import { Badge } from "@/components/ui/badge"
import { FilterBar, type Filter, type FilterFieldDef, type FilterOption } from "@/components/ui/filter-token-bar"
import { SeriesLineChart } from "@/components/ui/line-chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { CHART_TOOLTIP_CLASS, ExpandablePanel, PanelChartSkeleton, PanelError, PanelLegend,
  panelChartClass } from "@/components/dashboard-panel"
import { hoyISO, inicioMes, inicioSemanaNomina, semanaNomina, sumarDias, sumarMeses } from "@/lib/fechas"
import { cn } from "@/lib/utils"
import {
  usePrimerMesRegistros, useRegistrosSemana, useUltimoDiaRegistros,
  type RegistrosComparativoEmpleado, type RegistrosEmpleado, type RegistrosPunto, type TipoPeriodo,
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

function PuntoTooltip({ punto, departamentos, plural, tipo, enfocado }: {
  punto: RegistrosPunto
  departamentos: readonly string[]
  plural: string
  tipo: TipoPeriodo
  enfocado?: string | null
}) {
  const filas = departamentos
    .map((name, index) => ({ name, value: punto.valores[index] ?? 0, color: lineColor(index) }))
    .filter(entry => entry.value > 0 && (!enfocado || entry.name === enfocado))
    .sort((a, b) => b.value - a.value)
  const total = filas.reduce((sum, entry) => sum + entry.value, 0)
  return (
    <div className={CHART_TOOLTIP_CLASS}>
      <div className="mb-1.5 flex items-baseline justify-between gap-4">
        <p className="text-label-sm text-foreground">{tituloPunto(tipo, punto)}</p>
        {filas.length > 1 && <span className="text-body-sm text-muted-foreground">{total}</span>}
      </div>
      {filas.length === 0 ? (
        <p className="text-muted-foreground">Sin {plural}</p>
      ) : (
        <ul className="space-y-1">
          {filas.map(entry => (
            <li key={entry.name} className="flex items-center justify-between gap-4">
              <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-sm" style={{ background: entry.color }} aria-hidden="true" />
                <span className="truncate">{nombrePropio(entry.name)}</span>
              </span>
              <span className="font-medium text-foreground">{entry.value}</span>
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

/** Etiqueta corta de columna para el periodo ("Sem 50" o "Nov"). */
const columnaPeriodo = (tipo: TipoPeriodo, inicio: string) => tipo === "semana"
  ? `Sem ${semanaNomina(inicio).semana}`
  : capitalize(formatFecha(inicio, { month: "short" }))

type FiltroComparativo = "todos" | "corrigio" | "bajo" | "subio" | "igual"

function CambioCelda({ item }: { item: RegistrosComparativoEmpleado }) {
  if (item.estado === "corrigio") {
    return <Badge variant="success" size="sm" icon={BadgeCheck} className="justify-end">Corrigió</Badge>
  }
  if (item.estado === "bajo") {
    return <Badge variant="success" size="sm" icon={TrendingDown} className="justify-end">{item.diferencia}</Badge>
  }
  if (item.estado === "subio" || item.estado === "nuevo") {
    return <Badge variant="destructive" size="sm" icon={TrendingUp} className="justify-end">+{item.diferencia}</Badge>
  }
  return (
    <span className="inline-flex items-center justify-end gap-1 text-body-sm text-muted-foreground">
      <Minus className="size-3.5" aria-hidden="true" />
      Igual
    </span>
  )
}

function TablaPersonalComparativa({
  items,
  labelAnterior,
  labelActual,
}: {
  items: readonly RegistrosComparativoEmpleado[]
  labelAnterior: string
  labelActual: string
}) {
  const [filtro, setFiltro] = useState<FiltroComparativo>("todos")
  const conteos = {
    todos: items.length,
    corrigio: items.filter(i => i.estado === "corrigio").length,
    bajo: items.filter(i => i.estado === "bajo").length,
    subio: items.filter(i => i.estado === "subio" || i.estado === "nuevo").length,
    igual: items.filter(i => i.estado === "igual").length,
  }
  const filtroActivo: FiltroComparativo = filtro !== "todos" && conteos[filtro] === 0 ? "todos" : filtro
  const visibles = filtroActivo === "todos"
    ? items
    : filtroActivo === "subio"
      ? items.filter(i => i.estado === "subio" || i.estado === "nuevo")
      : items.filter(i => i.estado === filtroActivo)

  const opciones: readonly { id: FiltroComparativo; label: string; count: number; tone?: string }[] = [
    { id: "todos", label: "Todos", count: conteos.todos },
    { id: "corrigio", label: "Corrigieron", count: conteos.corrigio, tone: "text-success" },
    { id: "bajo", label: "Bajaron", count: conteos.bajo, tone: "text-success" },
    { id: "subio", label: "Subieron", count: conteos.subio, tone: "text-destructive" },
    { id: "igual", label: "Igual", count: conteos.igual },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar comparativo de personal">
        {opciones.filter(op => op.id === "todos" || op.count > 0).map(op => {
          const activo = filtroActivo === op.id
          return (
            <button
              key={op.id}
              type="button"
              aria-pressed={activo}
              onClick={() => setFiltro(op.id)}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-body-sm transition-colors duration-(--motion-fast-duration)",
                activo ? "ui-seleccion font-medium text-primary-text" : "text-muted-foreground hover:bg-row-hover hover:text-foreground",
              )}
            >
              <span>{op.label}</span>
              <span className={cn(activo ? "text-primary-text" : op.tone ?? "text-muted-foreground")}>{op.count}</span>
            </button>
          )
        })}
      </div>

      <div className="min-h-0 overflow-auto overscroll-contain rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="w-10">#</TableHead>
              <TableHead scope="col">Empleado</TableHead>
              <TableHead scope="col" className="hidden md:table-cell">Departamento</TableHead>
              <TableHead scope="col" className="w-24 text-right">{labelAnterior}</TableHead>
              <TableHead scope="col" className="w-24 text-right">{labelActual}</TableHead>
              <TableHead scope="col" className="w-32 text-right">Cambio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibles.map(item => (
              <TableRow key={item.numero}>
                <TableCell className="text-muted-foreground">{item.actual > 0 ? item.posicion : "—"}</TableCell>
                <TableCell>
                  <span className="block text-foreground">{item.numero} · {nombrePropio(item.nombre)}</span>
                  <span className="block text-body-sm text-muted-foreground md:hidden">{nombrePropio(item.departamento)}</span>
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">{nombrePropio(item.departamento)}</TableCell>
                <TableCell className="text-right text-muted-foreground">{item.anterior}</TableCell>
                <TableCell className={cn("text-right font-medium", item.actual === 0 ? "text-success" : "text-foreground")}>{item.actual}</TableCell>
                <TableCell className="text-right"><CambioCelda item={item} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function TablaPersonal({ empleados, plural, conMinutos }: { empleados: RegistrosEmpleado[]; plural: string; conMinutos?: boolean }) {
  return (
    // Ampliada, la tabla se ajusta al alto disponible: lo que no cabe se desplaza aquí (no se recorta).
    <div className="min-h-0 overflow-auto overscroll-contain rounded-xl border">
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
              <TableCell className="text-muted-foreground">{empleado.posicion}</TableCell>
              <TableCell>{empleado.numero} · {nombrePropio(empleado.nombre)}</TableCell>
              <TableCell className="text-muted-foreground">{nombrePropio(empleado.departamento)}</TableCell>
              <TableCell className="text-right">{empleado.cantidad}</TableCell>
              {conMinutos && <TableCell className="text-right">{empleado.minutos}</TableCell>}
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
export default function RegistrosSemanaChart({
  config,
  label,
  compararPersonal = false,
}: {
  config: RegistroPorDiaConfig
  label: string
  /** En Vista › Personal compara cada empleado contra la semana o mes anterior (incluye quienes bajaron a 0). */
  compararPersonal?: boolean
}) {
  const [hoy] = useState(hoyISO)
  const [actual] = useState(() => ({ semana: inicioSemanaNomina(hoy), mes: inicioMes(hoy) }))
  const [tipo, setTipo] = useState<TipoPeriodo>("semana")
  const [inicios, setInicios] = useState(actual)
  const inicio = inicios[tipo]
  const [vista, setVista] = useState<Vista>("departamentos")
  const [deptoFijo, setDeptoFijo] = useState<string | null>(null)
  const [deptoHover, setDeptoHover] = useState<string | null>(null)
  // Abre en la última semana o mes con registros si el actual aún no tiene (hasta que la persona
  // cambie el periodo a mano).
  const ultimoDia = useUltimoDiaRegistros(config)
  const [periodoElegido, setPeriodoElegido] = useState(false)
  if (!periodoElegido && ultimoDia !== undefined) {
    setPeriodoElegido(true)
    if (ultimoDia) setInicios({
      semana: ultimoDia < actual.semana ? inicioSemanaNomina(ultimoDia) : actual.semana,
      mes: ultimoDia < actual.mes ? inicioMes(ultimoDia) : actual.mes,
    })
  }
  // No consulta hasta saber qué periodo abrir: así no se descarga una semana vacía que se tira.
  const { loading, error, data, refresh } = useRegistrosSemana(config, tipo, inicio, periodoElegido, compararPersonal)
  const primerMes = usePrimerMesRegistros(config)
  const periodo = textoPeriodo(tipo, inicio)
  const inicioAnterior = tipo === "semana" ? sumarDias(inicio, -7) : sumarMeses(inicio, -1)
  const labelAnterior = columnaPeriodo(tipo, inicioAnterior)
  const labelActual = columnaPeriodo(tipo, inicio)
  const unidad = tipo === "semana" ? "Semana" : "Mes"
  const tieneComparativo = Boolean(compararPersonal && data?.comparativo && data.comparativo.length > 0)
  const sinRegistros = !data || (data.empleados.length === 0 && !tieneComparativo)
  const estado = loading ? "cargando" : error ? "error" : sinRegistros ? "vacio" : vista
  const claveContenido = `${estado}-${tipo}-${inicio}`

  // Periodo y su valor son contexto obligatorio: tokens fijos sin + Filtrar (design.md, filter-token-bar).
  const campos: FilterFieldDef[] = [
    { id: "periodo", label: "Periodo", icon: <CalendarRange aria-hidden="true" />, operators: [], options: PERIODOS.map(item => ({ ...item })) },
    { id: "valor", label: unidad, icon: <CalendarDays aria-hidden="true" />, operators: [], options: opcionesPeriodo(tipo, actual[tipo], inicio, primerMes) },
  ]
  const hayDatos = !loading && !error && !sinRegistros
  // Vista: solo con registros (sin ellos no hay nada que ver de otra forma).
  if (hayDatos) campos.push({ id: "vista", label: "Vista", icon: <Eye aria-hidden="true" />, operators: [], options: VISTAS.map(item => ({ ...item })) })
  const filtros: Filter[] = [
    { id: "periodo", field: "periodo", operator: "is", values: [tipo], locked: true },
    { id: "valor", field: "valor", operator: "is", values: [inicio], locked: true },
    ...(hayDatos ? [{ id: "vista", field: "vista", operator: "is", values: [vista], locked: true } satisfies Filter] : []),
  ]
  const deptoEnfocado = data && (deptoHover ?? deptoFijo) && data.departamentos.includes((deptoHover ?? deptoFijo)!)
    ? (deptoHover ?? deptoFijo)
    : null
  const deptoFijoValido = data && deptoFijo && data.departamentos.includes(deptoFijo) ? deptoFijo : null

  // Totales por departamento en el periodo visible (excluye días/semanas futuros).
  const totalesPorDepto = data
    ? data.departamentos.map((_, index) =>
        data.puntos.reduce((sum, punto) => sum + (punto.desde > hoy ? 0 : (punto.valores[index] ?? 0)), 0),
      )
    : []
  const parcialIdx = data ? data.puntos.findIndex(punto => punto.desde <= hoy && punto.hasta >= hoy) : -1
  const parcialDesde = parcialIdx > 0 ? parcialIdx : undefined

  // Serie enfocada va al final para pintarse siempre encima de las atenuadas.
  const seriesOrdenadas = data
    ? data.departamentos
        .map((nombre, index) => ({ nombre, index }))
        .sort((a, b) => (a.nombre === deptoEnfocado ? 1 : b.nombre === deptoEnfocado ? -1 : a.index - b.index))
    : []

  // Vista activa: carga, error, sin registros, tabla de personal o gráfica por departamento.
  const contenido = (expanded: boolean) => (
    <>
      {loading ? (
        <PanelChartSkeleton label={config.plural} expanded={expanded} titleSlot={null} />
      ) : error ? (
        <PanelError message={error} onRetry={refresh} />
      ) : !data || sinRegistros ? (
        <EmptyState
          size="sm"
          icon={<Timer className="text-muted-foreground" aria-hidden="true" />}
          title={`Sin ${config.plural} en ${periodo}.`}
          description={`Cambia ${tipo === "semana" ? "la semana" : "el mes"} para ver ${tipo === "semana" ? "otras" : "otros"}.`}
        />
      ) : vista === "personal" ? (
        compararPersonal && data.comparativo ? (
          <TablaPersonalComparativa
            key={`${tipo}-${inicio}`}
            items={data.comparativo}
            labelAnterior={labelAnterior}
            labelActual={labelActual}
          />
        ) : (
          <TablaPersonal empleados={data.empleados} plural={config.plural} conMinutos={config.conMinutos} />
        )
      ) : data.empleados.length === 0 ? (
        <EmptyState
          size="sm"
          icon={<BadgeCheck className="text-success" aria-hidden="true" />}
          title={`Sin ${config.plural} en ${periodo}.`}
          description="Cambia a Personal para ver quién corrigió respecto al periodo anterior."
        />
      ) : (
        <>
          <SeriesLineChart<RegistrosPunto>
            data={data.puntos}
            getXLabel={etiquetaPunto(tipo)}
            ariaLabel={`${capitalize(config.plural)} por ${tipo === "semana" ? "día" : "semana"} en ${periodo}, en los ${data.departamentos.length} departamentos con más ${config.plural}`}
            allowDecimals={false}
            plotClassName={panelChartClass(expanded)}
            className={cn(expanded && "flex-1")}
            series={seriesOrdenadas.map(({ nombre, index }) => {
              const resaltada = deptoEnfocado === nombre
              const atenuada = Boolean(deptoEnfocado && !resaltada)
              return {
                id: nombre,
                label: nombre,
                color: lineColor(index),
                // Fechas futuras en null: no pinta una caída falsa a cero al final del mes/semana.
                getValue: punto => (punto.desde > hoy ? null : (punto.valores[index] ?? 0)),
                parcialDesde,
                dashed: isSecondary(index),
                strokeWidth: resaltada ? 2.75 : 2,
                showDots: true,
                hideZeroDots: true,
                dimmed: atenuada,
                area: data.departamentos.length === 1 || resaltada,
                areaOpacity: resaltada ? 0.16 : undefined,
                tip: data.departamentos.length === 1 || resaltada,
              }
            })}
            renderTooltip={punto => (
              <PuntoTooltip punto={punto} departamentos={data.departamentos} plural={config.plural} tipo={tipo} enfocado={deptoFijoValido} />
            )}
          />
          <PanelLegend
            activeId={deptoEnfocado}
            selectedId={deptoFijoValido}
            onSelect={id => setDeptoFijo(actualFijo => (actualFijo === id ? null : id))}
            onHover={setDeptoHover}
            items={data.departamentos.map((nombre, index) => ({
              id: nombre,
              label: nombrePropio(nombre) ?? nombre,
              value: totalesPorDepto[index],
              color: lineColor(index),
              outline: isSecondary(index),
            }))}
          />
        </>
      )}
    </>
  )

  return (
    <ExpandablePanel
      variant="band"
      label={label}
      headerActions={
        <FilterBar
          hideAdd
          aria-label={`Periodo de ${config.plural}`}
          fields={campos}
          value={filtros}
          onChange={next => {
            setDeptoFijo(null)
            setDeptoHover(null)
            setPeriodoElegido(true)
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
      {({ expanded }) => (
        <div className={cn("space-y-4", expanded && "flex min-h-0 flex-1 flex-col")}>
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
