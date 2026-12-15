"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SkeletonList } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { useAlCambiar } from "@/lib/hooks/useAlCambiar"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import {
  DEFINICIONES, cargarParametrosReclutamiento, guardarParametro, validarParametro,
  type ClaveParametro, type DefinicionParametro, type DiasTurno, type ParametrosReclutamiento, type ReglaFestivo,
} from "@/lib/reclutamiento/parametros"
import { TURNOS } from "@/lib/catalogos/personal"
import { Checkbox } from "@/components/ui/checkbox"
import type { DiaMes } from "@/lib/temporada-navidad"
import { recordado, recordar } from "@/lib/reclutamiento/memoria"

const MES = new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: "UTC" })
const DIA_SEMANA = new Intl.DateTimeFormat("es-MX", { weekday: "long", timeZone: "UTC" })
const capitalizar = (texto: string) => texto.charAt(0).toLocaleUpperCase("es-MX") + texto.slice(1)
// 2026-01-04 fue domingo: sumando días se obtiene cada nombre de la semana (0 = domingo).
const MESES = Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: capitalizar(MES.format(Date.UTC(2026, i, 1))) }))
const DIAS = Array.from({ length: 7 }, (_, i) => ({ value: String(i), label: DIA_SEMANA.format(Date.UTC(2026, 0, 4 + i)) }))
const OCURRENCIAS = [
  { value: "1", label: "Primer" }, { value: "2", label: "Segundo" }, { value: "3", label: "Tercer" },
  { value: "4", label: "Cuarto" }, { value: "5", label: "Quinto" },
]

/** Valor como se lee en la tabla. */
function valorLegible(def: DefinicionParametro, p: ParametrosReclutamiento): string {
  const valor = p[def.clave]
  if (def.tipo === "porcentaje") return `${valor}%`
  if (def.tipo === "dias") return `${valor} ${valor === 1 ? "día" : "días"}`
  if (def.tipo === "lista") return `${(valor as string[]).length} ${def.clave === "fuentes" ? "fuentes" : "textos"}`
  if (def.tipo === "festivos") return `${(valor as ReglaFestivo[]).length} festivos`
  if (def.tipo === "dia_mes") return `${(valor as DiaMes).dia} de ${MES.format(Date.UTC(2026, (valor as DiaMes).mes - 1, 1))}`
  if (def.tipo === "dias_turno") {
    const capturados = TURNOS.filter(turno => (valor as DiasTurno)[turno]?.length).length
    return `${capturados} de ${TURNOS.length} turnos`
  }
  return String(valor)
}

// Los cuatro usos de Reclutamiento comparten pestaña; los demás son su propio módulo.
const DE_RECLUTAMIENTO = new Set<DefinicionParametro["uso"]>(["Reporte diario", "Indicadores", "Vacaciones y permisos", "Candidatos"])
const moduloDe = (def: DefinicionParametro) => DE_RECLUTAMIENTO.has(def.uso) ? "Reclutamiento" : def.uso
const MODULOS: string[] = [...new Set(DEFINICIONES.map(moduloDe))]
const CLAVE_MODULO = "parametros-modulo"

/** Último módulo elegido en este navegador; el primero si no hay o ya no existe. */
function moduloGuardado(): string {
  try {
    const guardado = localStorage.getItem(CLAVE_MODULO)
    return guardado && MODULOS.includes(guardado) ? guardado : MODULOS[0]
  } catch {
    return MODULOS[0]
  }
}

/**
 * Parámetros (solo dev): metas, umbrales de color, fuentes, política y festivos de Reclutamiento,
 * y las metas de Capacitación, Seguridad y Kanban, que antes estaban escritos en el código. Clic en un renglón abre su editor; se guarda uno a la vez.
 */
export function ParametrosTab() {
  const [parametros, setParametros] = useState<ParametrosReclutamiento | null>(() => recordado("parametros"))
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<DefinicionParametro | null>(null)
  // Las pestañas solo se pintan con los parámetros ya cargados en el navegador: no hay render de servidor que desentone.
  const [modulo, setModuloElegido] = useState(moduloGuardado)
  const setModulo = (valor: string) => {
    setModuloElegido(valor)
    try { localStorage.setItem(CLAVE_MODULO, valor) } catch { /* sin almacenamiento, solo dura la visita */ }
  }
  const delModulo = DEFINICIONES.filter(def => moduloDe(def) === modulo)
  // Fuera de Reclutamiento, "Se usa en" repetiría el nombre de la pestaña.
  const conUso = modulo === "Reclutamiento"

  const cargar = useCallback(async () => {
    try {
      setParametros(recordar("parametros", await cargarParametrosReclutamiento()))
      setError(null)
    } catch (err) {
      setError(describeSupabaseError(err, "No se pudieron cargar los parámetros"))
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
  useEffect(() => { void cargar() }, [cargar])

  if (error) return <ErrorState fullScreen={false} title="No se pudieron cargar los parámetros" description={error} primaryAction={{ label: "Reintentar", onClick: () => void cargar() }} />
  if (!parametros) return <SkeletonList label="Cargando parámetros" />

  return (
    <>
      {/* Escritorio: pestañas. Teléfono: no caben las seis, así que se elige en un select. */}
      <Tabs value={modulo} onValueChange={setModulo} className="mb-4 max-md:hidden">
        <TabsList aria-label="Módulo">
          {MODULOS.map(m => <TabsTrigger key={m} value={m}>{m}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      <Select value={modulo} onValueChange={setModulo}>
        <SelectTrigger aria-label="Módulo" className="mb-4 w-full md:hidden"><SelectValue /></SelectTrigger>
        <SelectContent>{MODULOS.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
      </Select>
      <Card className="min-w-0 overflow-hidden">
        <Table className="table-fixed">
          <caption className="sr-only">Parámetros de {modulo}; elige uno para editarlo</caption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Parámetro</TableHead>
              {conUso && <TableHead scope="col" className="hidden w-36 md:table-cell">Se usa en</TableHead>}
              <TableHead scope="col" className="w-32 text-right">Valor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {delModulo.map(def => (
              <TableRow key={def.clave} className="cursor-pointer" onClick={() => setEditando(def)}>
                <TableCell>
                  <button type="button" onClick={event => { event.stopPropagation(); setEditando(def) }}
                    className="block w-full truncate rounded-md text-left text-label-sm text-foreground">
                    {def.nombre}
                  </button>
                  <span className="block truncate text-body-sm text-muted-foreground">{def.descripcion}</span>
                </TableCell>
                {conUso && <TableCell className="hidden truncate text-body-sm text-muted-foreground md:table-cell">{def.uso}</TableCell>}
                <TableCell className="truncate text-right text-foreground">{valorLegible(def, parametros)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <ParametroDialog def={editando} parametros={parametros} onClose={() => setEditando(null)} onGuardado={cargar} />
    </>
  )
}

/** Borrador del editor: números como texto (se escriben a medias), listas como renglones. */
type Borrador = string | ReglaFestivo[] | DiaMes | DiasTurno

function aBorrador(def: DefinicionParametro, p: ParametrosReclutamiento): Borrador {
  const valor = p[def.clave]
  if (def.tipo === "lista") return (valor as string[]).join("\n")
  if (def.tipo === "festivos") return (valor as ReglaFestivo[]).map(regla => ({ ...regla }))
  if (def.tipo === "dia_mes") return { ...(valor as DiaMes) }
  if (def.tipo === "dias_turno") return Object.fromEntries(TURNOS.map(turno => [turno, [...((valor as DiasTurno)[turno] ?? [])]]))
  return String(valor)
}

function deBorrador(def: DefinicionParametro, borrador: Borrador): ParametrosReclutamiento[ClaveParametro] {
  if (def.tipo === "lista") return (borrador as string).split("\n").map(t => t.trim()).filter(Boolean)
  if (def.tipo === "festivos") return (borrador as ReglaFestivo[]).map(regla => ({ ...regla, label: regla.label.trim() }))
  if (def.tipo === "dia_mes") return borrador as DiaMes
  if (def.tipo === "dias_turno") return borrador as DiasTurno
  if (def.tipo === "fuente") return borrador as string
  return (borrador as string).trim() === "" ? Number.NaN : Number(borrador)
}

function ParametroDialog({ def, parametros, onClose, onGuardado }: {
  def: DefinicionParametro | null
  parametros: ParametrosReclutamiento
  onClose: () => void
  onGuardado: () => Promise<void>
}) {
  const id = useId()
  const [borrador, setBorrador] = useState<Borrador>("")
  const [problema, setProblema] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useAlCambiar(def?.clave ?? null, clave => {
    if (!clave || !def) return
    setBorrador(aBorrador(def, parametros))
    setProblema(null)
  })

  async function guardar() {
    if (!def) return
    const valor = deBorrador(def, borrador)
    const encontrado = validarParametro(def.clave, valor, parametros)
    if (encontrado) { setProblema(encontrado); return }
    setGuardando(true)
    try {
      await guardarParametro(def.clave, valor)
      notify.success(`${def.nombre} guardado`)
      await onGuardado()
      onClose()
    } catch (err) {
      setProblema(describeSupabaseError(err, "No se pudo guardar el parámetro"))
    } finally {
      setGuardando(false)
    }
  }

  const cambiar = (valor: Borrador) => { setBorrador(valor); setProblema(null) }
  const campoId = `${id}-valor`
  // Al cambiar de parámetro, el primer render aún trae el borrador anterior.
  const diaMes = def?.tipo === "dia_mes" && typeof borrador === "object" && !Array.isArray(borrador) ? borrador as DiaMes : null

  return (
    <ResponsiveShell open={def !== null} onClose={onClose} size={def?.tipo === "festivos" ? "lg" : "sm"}
      title={def?.nombre ?? "Parámetro"} description={def?.descripcion}>
      <ModalHeader title={def?.nombre ?? ""} subtitle={def?.descripcion} onClose={onClose} />
      <ModalBody className="space-y-4">
        {def && (def.tipo === "porcentaje" || def.tipo === "dias" || def.tipo === "numero") && (
          <Field label={<>{def.tipo === "porcentaje" ? "Porcentaje" : def.tipo === "dias" ? "Días" : "Cantidad"}</>}>
            <Input id={campoId} type="number" min={0} max={def.tipo === "porcentaje" ? 100 : undefined}
              step={def.tipo === "porcentaje" ? 0.1 : 1} inputMode="decimal" value={borrador as string}
              aria-invalid={Boolean(problema) || undefined}
              onChange={event => cambiar(event.target.value)}
              onKeyDown={event => { if (event.key === "Enter") void guardar() }} />
          </Field>
        )}
        {def?.tipo === "fuente" && (
          <Field label="Fuente" id={campoId}>
            <Select value={borrador as string} onValueChange={cambiar}>
              <SelectTrigger id={campoId}><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent>
                {parametros.fuentes.map(fuente => <SelectItem key={fuente} value={fuente}>{fuente}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        )}
        {def?.tipo === "lista" && (
          <Field label={<>Un renglón por {def.clave === "fuentes" ? "fuente" : "texto"}</>}>
            <Textarea id={campoId} value={borrador as string} rows={8} aria-invalid={Boolean(problema) || undefined}
              onChange={event => cambiar(event.target.value)} />
          </Field>
        )}
        {def?.tipo === "festivos" && Array.isArray(borrador) && <EditorFestivos reglas={borrador} onChange={cambiar} />}
        {def?.tipo === "dias_turno" && typeof borrador === "object" && !Array.isArray(borrador) && (
          <EditorDiasTurno dias={borrador as DiasTurno} onChange={cambiar} />
        )}
        {def?.tipo === "dia_mes" && diaMes && (
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <Field label="Mes" id={campoId}>
              <Select value={String(diaMes.mes)} onValueChange={mes => cambiar({ ...diaMes, mes: Number(mes) })}>
                <SelectTrigger id={campoId}><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-60">{MESES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Día">
              <Input id={`${campoId}-dia`} type="number" min={1} max={31} inputMode="numeric" value={String(diaMes.dia)}
                aria-invalid={Boolean(problema) || undefined}
                onChange={event => cambiar({ ...diaMes, dia: Number(event.target.value) })}
                onKeyDown={event => { if (event.key === "Enter") void guardar() }} />
            </Field>
          </div>
        )}
        <InlineError>{problema}</InlineError>
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={() => void guardar()} saving={guardando} />
    </ResponsiveShell>
  )
}

// 2026-01-05 fue lunes: sumando días se obtiene cada nombre de la semana (ISO: 1 = lunes).
const DIAS_ISO = Array.from({ length: 7 }, (_, i) => ({ iso: i + 1, label: capitalizar(DIA_SEMANA.format(Date.UTC(2026, 0, 5 + i))) }))

/** Un renglón por turno de Plantilla con los días que trabaja. */
function EditorDiasTurno({ dias, onChange }: { dias: DiasTurno; onChange: (dias: DiasTurno) => void }) {
  const id = useId()
  const marcar = (turno: string, iso: number, marcado: boolean) => {
    const actuales = dias[turno] ?? []
    onChange({ ...dias, [turno]: (marcado ? [...actuales, iso] : actuales.filter(d => d !== iso)).sort((a, b) => a - b) })
  }
  return (
    <ul aria-label="Días por turno" className="space-y-4">
      {TURNOS.map(turno => (
        <li key={turno} role="group" aria-labelledby={`${id}-${turno}`} className="space-y-2">
          <p id={`${id}-${turno}`} className="text-label-sm text-foreground">{turno === "Mixto" ? "Mixto" : `Turno ${turno}`}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {DIAS_ISO.map(dia => {
              const campo = `${id}-${turno}-${dia.iso}`
              return (
                <label key={dia.iso} htmlFor={campo} className="flex items-center gap-2 text-body-sm text-foreground">
                  <Checkbox id={campo} checked={(dias[turno] ?? []).includes(dia.iso)}
                    onCheckedChange={marcado => marcar(turno, dia.iso, marcado === true)} />
                  {dia.label.slice(0, 3)}
                </label>
              )
            })}
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Un renglón por festivo: fecha fija (día del mes) o "n-ésimo día de la semana" del mes. */
function EditorFestivos({ reglas, onChange }: { reglas: ReglaFestivo[]; onChange: (reglas: ReglaFestivo[]) => void }) {
  const cambiar = (index: number, regla: ReglaFestivo) => onChange(reglas.map((r, i) => i === index ? regla : r))
  return (
    <div className="space-y-3">
      <ul aria-label="Días festivos" className="space-y-3">
        {reglas.map((regla, index) => {
          const fija = "dia" in regla
          const nombre = regla.label.trim() || `festivo ${index + 1}`
          return (
            <li key={index} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_minmax(0,1fr)_auto]">
              <Input aria-label={`Nombre del ${nombre}`} placeholder="Nombre" value={regla.label}
                onChange={event => cambiar(index, { ...regla, label: event.target.value })} className="max-sm:col-start-1" />
              <Select value={String(regla.mes)} onValueChange={mes => cambiar(index, { ...regla, mes: Number(mes) })}>
                <SelectTrigger aria-label={`Mes del ${nombre}`} className="max-sm:col-span-2"><SelectValue /></SelectTrigger>
                <SelectContent className="max-h-60">{MESES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={fija ? "fija" : "semana"} onValueChange={tipo => cambiar(index, tipo === "fija"
                ? { label: regla.label, mes: regla.mes, dia: 1 }
                : { label: regla.label, mes: regla.mes, dia_semana: 1, ocurrencia: 1 })}>
                <SelectTrigger aria-label={`Tipo de fecha del ${nombre}`} className="max-sm:col-span-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fija">Día del mes</SelectItem>
                  <SelectItem value="semana">Día de la semana</SelectItem>
                </SelectContent>
              </Select>
              {"dia" in regla ? (
                <Input type="number" min={1} max={31} inputMode="numeric" aria-label={`Día del ${nombre}`} value={String(regla.dia)}
                  onChange={event => cambiar(index, { ...regla, dia: Number(event.target.value) })} className="max-sm:col-span-2" />
              ) : (
                <div className="grid grid-cols-2 gap-2 max-sm:col-span-2">
                  <Select value={String(regla.ocurrencia)} onValueChange={o => cambiar(index, { ...regla, ocurrencia: Number(o) })}>
                    <SelectTrigger aria-label={`Semana del ${nombre}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{OCURRENCIAS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                  </Select>
                  <Select value={String(regla.dia_semana)} onValueChange={d => cambiar(index, { ...regla, dia_semana: Number(d) })}>
                    <SelectTrigger aria-label={`Día de la semana del ${nombre}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{DIAS.map(d => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <Button destructive type="button" variant="ghost" size="icon" className="max-sm:col-start-2 max-sm:row-start-1"
                aria-label={`Quitar ${nombre}`} onClick={() => onChange(reglas.filter((_, i) => i !== index))}>
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          )
        })}
      </ul>
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...reglas, { label: "", mes: 1, dia: 1 }])}>
        <Plus aria-hidden="true" />Agregar festivo
      </Button>
    </div>
  )
}
