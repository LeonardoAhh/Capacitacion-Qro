"use client"

import { useId, type ReactNode } from "react"
import { DateTextInput } from "@/components/ui/date-text-input"
import { PersonNameInput } from "@/components/ui/employee-inputs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { departamentoEn } from "@/lib/catalogos/organizacion"
import { useCatalogoOrganizacional } from "@/lib/hooks/useCatalogoOrganizacional"
import { ETAPAS, type DatosCandidato, type Etapa } from "@/lib/reclutamiento/candidatos"
import { useParametrosReclutamiento } from "@/lib/reclutamiento/parametros"
import { useReclutadores } from "@/lib/reclutamiento/reclutadores"
import { nombrePropio } from "@/lib/texto/nombre-propio"

/** Lo guardado se muestra aunque ya no esté en la lista, para no dejar el campo en blanco. */
const conActual = (opciones: readonly string[], actual: string | null) => actual && !opciones.includes(actual) ? [actual, ...opciones] : [...opciones]

/**
 * Campos del candidato, compartidos por el alta y la ficha. Departamento, área y puesto salen del
 * catálogo de cp; el reclutador, del catálogo de Reclutamiento (activos, más el que ya tenga).
 * Con `paso` muestra solo ese grupo (alta por pasos en el teléfono): 1 contacto, 2 puesto, 3 seguimiento.
 */
export function CandidatoCampos({ datos, onChange, paso }: { datos: DatosCandidato; onChange: (datos: DatosCandidato) => void; paso?: 1 | 2 | 3 }) {
  // Fuentes de candidatos: parametros_reclutamiento.fuentes.
  const { parametros } = useParametrosReclutamiento()
  const id = useId()
  const set = (cambios: Partial<DatosCandidato>) => onChange({ ...datos, ...cambios })
  const { catalogo, loading } = useCatalogoOrganizacional()
  const reclutadores = useReclutadores()
  const llave = departamentoEn(catalogo.jerarquia, datos.departamento)
  const areas = llave ? catalogo.jerarquia[llave].areas : []
  const puestos = llave ? catalogo.jerarquia[llave].puestos : []

  const campo = (sufijo: string, label: string, control: ReactNode, ancho = false) => (
    <div className={ancho ? "min-w-0 space-y-2 sm:col-span-2" : "min-w-0 space-y-2"}>
      <Label htmlFor={`${id}-${sufijo}`}>{label}</Label>
      {control}
    </div>
  )
  const lista = (sufijo: string, valor: string | null, opciones: { value: string; label: string }[], elegir: (v: string) => void, cargando = false) => (
    <Select value={valor ?? ""} onValueChange={elegir} disabled={!cargando && opciones.length === 0}>
      <SelectTrigger id={`${id}-${sufijo}`} loading={cargando}><SelectValue placeholder="Selecciona" /></SelectTrigger>
      <SelectContent className="max-h-60">
        {opciones.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  )
  const nombres = (opciones: string[]) => opciones.map(o => ({ value: o, label: nombrePropio(o) }))
  const ver = (n: 1 | 2 | 3) => !paso || paso === n

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {ver(1) && <>
      {campo("nombre", "Nombre completo",
        <PersonNameInput id={`${id}-nombre`} value={datos.nombre} onValueChange={nombre => set({ nombre })} />, true)}
      {campo("telefono", "Teléfono",
        <Input id={`${id}-telefono`} type="tel" inputMode="numeric" autoComplete="off" maxLength={10} className="tabular-nums"
          value={datos.telefono ?? ""} onChange={event => set({ telefono: event.target.value.replace(/\D/g, "") })} />)}
      {campo("email", "Correo (opcional)",
        <Input id={`${id}-email`} type="email" autoComplete="off" maxLength={254}
          value={datos.email ?? ""} onChange={event => set({ email: event.target.value })} />)}
      </>}

      {ver(2) && <>
      {campo("departamento", "Departamento",
        lista("departamento", datos.departamento, nombres(conActual(Object.keys(catalogo.jerarquia), datos.departamento)),
          departamento => set({ departamento, area: null, puesto: "" }), loading))}
      {campo("area", "Área", lista("area", datos.area, nombres(conActual(areas, datos.area)), area => set({ area }), loading))}
      {campo("puesto", "Puesto", lista("puesto", datos.puesto, nombres(conActual(puestos, datos.puesto || null)), puesto => set({ puesto }), loading), true)}
      </>}

      {ver(3) && <>
      {campo("etapa", "Etapa",
        lista("etapa", datos.etapa, ETAPAS.map(e => ({ value: e.value, label: e.label })), etapa => set({ etapa: etapa as Etapa })))}
      {campo("reclutador", "Reclutador",
        lista("reclutador", datos.reclutador_id,
          (reclutadores ?? []).filter(r => r.activo || r.id === datos.reclutador_id).map(r => ({ value: r.id, label: nombrePropio(r.nombre) })),
          reclutador_id => set({ reclutador_id }), !reclutadores))}
      {campo("fuente", "Fuente", lista("fuente", datos.fuente, conActual(parametros?.fuentes ?? [], datos.fuente).map(f => ({ value: f, label: f })), fuente => set({ fuente }), !parametros))}
      {campo("aplicacion", "Fecha de contacto",
        <DateTextInput id={`${id}-aplicacion`} value={datos.fecha_aplicacion} onValueChange={fecha_aplicacion => set({ fecha_aplicacion })} className="min-w-0" />)}
      {campo("cita", "Fecha de entrevista",
        <DateTextInput id={`${id}-cita`} value={datos.fecha_cita ?? ""} onValueChange={fecha_cita => set({ fecha_cita: fecha_cita || null })} className="min-w-0" />)}
      </>}
    </div>
  )
}
