"use client"

import { useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ModalBody, ModalFooter, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import type { CursoCatalogo, CursoPlan, DatosCurso, TipoCurso } from "@/lib/plan-anual"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { Pista } from "@/components/ui/tooltip"

/** Campos editables de un curso del plan; los comparten "Agregar curso" y su ficha. */
export interface CursoPlanForm {
  courseId: string
  area: string
  aplicaPara: string
  tipo: TipoCurso
}

export const cursoPlanForm = (curso: CursoPlan | null): CursoPlanForm => ({
  courseId: curso?.course_id ?? "",
  area: curso?.area_solicitante ?? "",
  aplicaPara: curso?.aplica_para ?? "",
  tipo: curso?.tipo ?? "interno",
})

/** Lo que falta para poder guardar, o null si está completo. */
export function faltaEnCurso(form: CursoPlanForm, catalog: CursoCatalogo[]): string | null {
  if (!catalog.some(item => item.id === form.courseId)) return "Falta el curso"
  if (!form.area.trim()) return "Falta el área que solicita"
  if (!form.aplicaPara.trim()) return "Falta a quién aplica"
  return null
}

export function datosDeCurso(form: CursoPlanForm, catalog: CursoCatalogo[]): DatosCurso | null {
  const selected = catalog.find(item => item.id === form.courseId)
  if (!selected) return null
  return { course_id: selected.id, nombre: selected.name, area_solicitante: form.area, aplica_para: form.aplicaPara, tipo: form.tipo }
}

export interface CatalogoCursos {
  catalog: CursoCatalogo[]
  catalogLoading: boolean
  catalogError: string | null
}

export function PlanAnualCourseFields({ curso, form, onChange, catalog, catalogLoading, catalogError }: CatalogoCursos & {
  /** Curso guardado: avisa si su nombre anterior no está vinculado al catálogo. */
  curso: CursoPlan | null
  form: CursoPlanForm
  onChange: (form: CursoPlanForm) => void
}) {
  const set = <K extends keyof CursoPlanForm>(key: K, value: CursoPlanForm[K]) => onChange({ ...form, [key]: value })
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="plan-curso-nombre">Nombre del curso</Label>
        {catalogLoading ? <Skeleton className="h-(--control-height) w-full" /> : (
          <Select value={form.courseId} onValueChange={value => set("courseId", value)}>
            <SelectTrigger id="plan-curso-nombre" disabled={Boolean(catalogError) || catalog.length === 0}>
              <SelectValue placeholder="Selecciona un curso del catálogo" />
            </SelectTrigger>
            <SelectContent matchTriggerWidth className="max-h-60">
              {catalog.map(item => <Pista texto={item.name} key={item.id}><SelectItem value={item.id}>{item.name}</SelectItem></Pista>)}
            </SelectContent>
          </Select>
        )}
        {curso && !curso.course_id && (
          <p className="text-body-sm text-muted-foreground">Nombre anterior: {curso.nombre}. Selecciona su curso del catálogo para vincularlo.</p>
        )}
        {!catalogLoading && catalog.length === 0 && !catalogError && (
          <p className="text-body-sm text-muted-foreground">No hay cursos en el catálogo de Plantilla.</p>
        )}
        {catalogError && <p role="alert" className="text-body-sm text-destructive">{catalogError}</p>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="plan-curso-area">Área que solicita</Label>
          <Input id="plan-curso-area" value={form.area} onChange={event => set("area", event.target.value)} maxLength={150} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="plan-curso-aplica">Aplica para</Label>
          <Input id="plan-curso-aplica" value={form.aplicaPara} onChange={event => set("aplicaPara", event.target.value)} maxLength={150} />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="plan-curso-tipo">Tipo de curso</Label>
        <Select value={form.tipo} onValueChange={value => set("tipo", value as TipoCurso)}>
          <SelectTrigger id="plan-curso-tipo"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="interno">Interno</SelectItem>
            <SelectItem value="externo">Externo</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/** Alta de un curso en el mes; editar y eliminar viven en su ficha (PlanAnualCourseRecord). */
export function PlanAnualCourseDialog({ mes, catalog, catalogLoading, catalogError, onClose, onSave }: CatalogoCursos & {
  mes: string
  onClose: () => void
  onSave: (datos: DatosCurso) => Promise<void>
}) {
  const [form, setForm] = useState<CursoPlanForm>(() => cursoPlanForm(null))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    const datos = datosDeCurso(form, catalog)
    if (!datos || faltaEnCurso(form, catalog)) {
      setError("Selecciona un curso del catálogo y completa área solicitante y destinatarios.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await onSave(datos)
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar el curso"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <ResponsiveShell open onClose={onClose} size="sm" title="Agregar curso">
      <ModalHeader title="Agregar curso" subtitle={mes} onClose={onClose} />
      <ModalBody className="grid gap-4">
        <PlanAnualCourseFields curso={null} form={form} onChange={next => { setForm(next); setError(null) }}
          catalog={catalog} catalogLoading={catalogLoading} catalogError={catalogError} />
        {error && <p role="alert" className="text-body-sm text-destructive">{error}</p>}
      </ModalBody>
      <ModalFooter onCancel={onClose} onConfirm={handleSave} saving={saving}
        confirmDisabled={catalogLoading || Boolean(catalogError) || catalog.length === 0} confirmLabel="Guardar curso" />
    </ResponsiveShell>
  )
}
