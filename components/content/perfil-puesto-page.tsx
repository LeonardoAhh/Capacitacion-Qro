"use client"

import { useEffect, useId, useState } from "react"
import { ClipboardList } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { InlineError } from "@/components/ui/alert"
import { confirm } from "@/components/ui/confirm-dialog"
import { guardarCaptura, leerCaptura, perfilDeCaptura, porcentajeCumplimiento, type CapturaPerfil } from "@/lib/perfil-puesto/capturas"
import { leerPerfilDePuesto, puestoBase, type PerfilPuesto } from "@/lib/perfil-puesto/perfiles"
import { useRole } from "@/lib/hooks/useRole"
import { aISO } from "@/lib/fechas"
import { notify } from "@/lib/notify"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { EmptyState } from "@/components/ui/empty-state"
import { formatDiaCompleto } from "@/components/ui/month-calendar"
import { RecordField } from "@/components/ui/record-field"
import { Skeleton } from "@/components/ui/skeleton"
import { useReclutadores } from "@/lib/reclutamiento/reclutadores"
import { supabase } from "@/lib/supabase/client"
import { nombrePropio } from "@/lib/texto/nombre-propio"

interface EmpleadoPerfil {
  nombre: string
  puesto: string | null
  fecha_ingreso: string | null
  reclutador_id: string | null
}

/** Perfil de puesto de un empleado de Plantilla (llega con ?empleado=número). */
export function PerfilPuestoPage({ numeroEmpleado }: { numeroEmpleado: string | null }) {
  // undefined: cargando; null: no se encontró.
  const [empleado, setEmpleado] = useState<EmpleadoPerfil | null | undefined>(numeroEmpleado ? undefined : null)
  const reclutadores = useReclutadores()

  useEffect(() => {
    if (!numeroEmpleado) return
    let activo = true
    void supabase.from("employees").select("nombre, puesto, fecha_ingreso, reclutador_id").eq("numero", numeroEmpleado).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error("No se pudo cargar el empleado:", error)
        if (activo) setEmpleado(data ?? null)
      })
    return () => { activo = false }
  }, [numeroEmpleado])

  if (empleado === undefined) return <Skeleton className="h-28 w-full" aria-label="Cargando empleado" />

  if (!empleado) {
    return (
      <EmptyState
        icon={<ClipboardList className="size-6 text-muted-foreground" aria-hidden="true" />}
        title="Empleado no encontrado"
        description="Abre el perfil de puesto desde el menú de un empleado en Plantilla."
      />
    )
  }

  const reclutador = empleado.reclutador_id ? reclutadores?.find(r => r.id === empleado.reclutador_id) : null

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-(--card-padding)">
          <dl className="grid gap-4 sm:grid-cols-3">
            <RecordField label="Empleado">{nombrePropio(empleado.nombre)}</RecordField>
            <RecordField label="Fecha de ingreso">{empleado.fecha_ingreso ? formatDiaCompleto(empleado.fecha_ingreso) : null}</RecordField>
            <RecordField label="Reclutador">
              {!empleado.reclutador_id ? "Sin asignar" : reclutadores === null ? "Cargando…" : reclutador ? nombrePropio(reclutador.nombre) : "Sin asignar"}
            </RecordField>
          </dl>
        </CardContent>
      </Card>

      {numeroEmpleado && <CapturaPerfilPuesto numeroEmpleado={numeroEmpleado} puesto={empleado.puesto} />}
    </div>
  )
}

const llaveDe = (seccion: string, requisito: string) => `${seccion}:${requisito}`

/**
 * Captura del perfil: se guarda una sola vez. Ya guardada se muestra tal como quedó (con los pesos de
 * entonces) y solo el rol dev real la puede corregir; la base aplica la misma regla.
 */
function CapturaPerfilPuesto({ numeroEmpleado, puesto }: { numeroEmpleado: string; puesto: string | null }) {
  const id = useId()
  const { role } = useRole()
  // undefined: cargando; null: sin captura / el puesto no tiene perfil.
  const [captura, setCaptura] = useState<CapturaPerfil | null | undefined>(undefined)
  const [perfilActual, setPerfilActual] = useState<PerfilPuesto | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [cumple, setCumple] = useState<Record<string, boolean>>({})
  const [comentarios, setComentarios] = useState("")

  useEffect(() => {
    let activo = true
    Promise.all([leerCaptura(numeroEmpleado), puesto ? leerPerfilDePuesto(puesto) : null])
      .then(([guardada, perfil]) => {
        if (!activo) return
        setCaptura(guardada)
        setPerfilActual(perfil)
        if (guardada) {
          setCumple(Object.fromEntries(guardada.requisitos.map(r => [llaveDe(r.seccion, r.requisito), r.cumple])))
          setComentarios(guardada.comentarios)
        }
      })
      .catch(err => { if (activo) setError(describeSupabaseError(err, "No se pudo cargar el perfil capturado")) })
    return () => { activo = false }
  }, [numeroEmpleado, puesto])

  if (error) return <InlineError>{error}</InlineError>
  if (captura === undefined || perfilActual === undefined) return <Skeleton className="h-40 w-full" aria-label="Cargando perfil" />

  // Lo capturado se ve con sus pesos de entonces; sin captura, con el perfil vigente del puesto.
  const perfil = captura ? perfilDeCaptura(captura) : perfilActual
  if (!perfil || !puesto) return <p className="text-body-sm text-muted-foreground">Este puesto aún no tiene perfil.</p>

  const editable = !captura || corrigiendo
  const marcado = (seccion: string, requisito: string) => cumple[llaveDe(seccion, requisito)] ?? false
  const porcentaje = porcentajeCumplimiento(perfil, marcado)

  async function guardar() {
    if (!perfil || !puesto) return
    if (!captura) {
      const ok = await confirm({
        title: "¿Guardar el perfil de puesto?",
        description: "Una vez guardado ya no se podrá editar.",
        confirmLabel: "Guardar",
      })
      if (!ok) return
    }
    setGuardando(true)
    try {
      const guardada = await guardarCaptura({
        numero_empleado: numeroEmpleado,
        puesto,
        perfil: captura?.perfil ?? puestoBase(puesto),
        requisitos: perfil.secciones.flatMap(s => s.requisitos.map(r => ({ seccion: s.titulo, requisito: r.requisito, peso: r.peso, cumple: marcado(s.titulo, r.requisito) }))),
        porcentaje,
        aprobatorio: perfil.aprobatorio,
        comentarios: comentarios.trim(),
      }, captura?.id)
      setCaptura(guardada)
      setCorrigiendo(false)
      notify.success(captura ? "Corrección guardada" : "Perfil de puesto guardado")
    } catch (err) {
      notify.error(describeSupabaseError(err, "No se pudo guardar el perfil de puesto"))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <>
      {perfil.secciones.map(seccion => (
        <SeccionPerfil key={seccion.titulo} {...seccion} disabled={!editable}
          cumple={requisito => marcado(seccion.titulo, requisito)}
          onCambiar={(requisito, valor) => setCumple(actual => ({ ...actual, [llaveDe(seccion.titulo, requisito)]: valor }))} />
      ))}
      <Card>
        <CardContent className="grid gap-4 p-(--card-padding) sm:grid-cols-[12rem_minmax(0,1fr)]">
          <dl>
            <RecordField label="% de cumplimiento">
              <span aria-live="polite" className="flex flex-wrap items-center gap-2">
                <span className="text-heading-xl">{porcentaje}%</span>
                {porcentaje >= perfil.aprobatorio
                  ? <Badge variant="success">Aprobado</Badge>
                  : <Badge variant="destructive">No aprobado</Badge>}
              </span>
              <span className="block text-body-sm text-muted-foreground">Aprobatorio: {perfil.aprobatorio}%</span>
            </RecordField>
          </dl>
          <Field label="Comentarios">
            <Textarea id={`${id}-comentarios`} value={comentarios} readOnly={!editable} onChange={event => setComentarios(event.target.value)} className="min-h-24" />
          </Field>
        </CardContent>
      </Card>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {captura && <p className="mr-auto text-body-sm text-muted-foreground">Capturado el {formatDiaCompleto(aISO(new Date(captura.capturado_en)))}. Solo dev puede corregirlo.</p>}
        {captura && corrigiendo && <Button variant="outline" onClick={() => {
          setCumple(Object.fromEntries(captura.requisitos.map(r => [llaveDe(r.seccion, r.requisito), r.cumple])))
          setComentarios(captura.comentarios)
          setCorrigiendo(false)
        }} disabled={guardando}>Cancelar</Button>}
        {captura && !corrigiendo && role === "dev" && <Button variant="outline" onClick={() => setCorrigiendo(true)}>Corregir</Button>}
        {editable && <Button onClick={() => void guardar()} loading={guardando}>{captura ? "Guardar corrección" : "Guardar"}</Button>}
      </div>
    </>
  )
}

/** Una sección del perfil: cada requisito con una casilla para marcar si el empleado cumple. */
function SeccionPerfil({ titulo, requisitos, cumple, onCambiar, disabled }: PerfilPuesto["secciones"][number] & {
  cumple: (requisito: string) => boolean
  onCambiar: (requisito: string, valor: boolean) => void
  disabled: boolean
}) {
  const id = useId()

  return (
    <Card>
      <CardContent className="space-y-3 p-(--card-padding)">
        <h2 className="text-label-sm text-foreground">{titulo}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {requisitos.map(({ requisito, valor, peso }, index) => (
            <li key={requisito} className="flex items-start gap-3">
              <Checkbox id={`${id}-${index}`} checked={cumple(requisito)} disabled={disabled} className="mt-0.5"
                onCheckedChange={valor => onCambiar(requisito, valor === true)} />
              <label htmlFor={`${id}-${index}`} className="min-w-0">
                {valor
                  ? <><span className="block text-body-sm text-muted-foreground">{requisito}</span><span className="block text-body-md text-foreground">{valor}</span></>
                  : <span className="block text-body-md text-foreground">{requisito}</span>}
                <span className="block text-body-sm text-muted-foreground">Vale {peso}%</span>
              </label>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}
