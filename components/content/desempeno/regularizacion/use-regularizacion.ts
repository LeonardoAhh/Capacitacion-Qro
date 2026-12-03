"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { notify } from "@/lib/notify"
import { registerUnsavedChangesGuard } from "@/lib/unsaved-changes"
import { supabase } from "@/lib/supabase/client"
import {
  aplicarActasDelPeriodo,
  aplicarIncumplimientosReglamentoDelPeriodo,
} from "@/lib/desempeno/actas-evaluacion"
import { crearBorradorEvaluacion } from "@/lib/desempeno/crear-borrador"
import { cargarCatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import { cargarCatalogoObjetivos } from "@/lib/desempeno/objetivos-base"
import { aplicarRetardosDelPeriodo } from "@/lib/desempeno/retardos-evaluacion"
import { cargarEvaluacionesVencidas, guardarEvaluacionTardia, type EvaluacionVencida } from "@/lib/desempeno/regularizacion/servicio"
import { validarEvaluacion, type DesempenoData } from "@/lib/types/desempeno"
import { describeSupabaseError } from "@/lib/supabase/errors"

export function useRegularizacion(enabled: boolean) {
  const [pendientes, setPendientes] = useState<EvaluacionVencida[]>([])
  const [selected, setSelected] = useState<EvaluacionVencida | null>(null)
  const [data, setData] = useState<DesempenoData | null>(null)
  const [motivo, setMotivo] = useState("")
  const [loading, setLoading] = useState(false)
  const [loadingDraft, setLoadingDraft] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [baseline, setBaseline] = useState("")
  const request = useRef(0)
  const dirty = Boolean(data && (JSON.stringify(data) !== baseline || motivo))

  const confirmarSalida = useCallback(async () => {
    if (!dirty) return true
    return notify.confirm({
      title: "Cambios sin guardar",
      description: "Si continúas, se perderá la captura tardía en curso.",
      confirmLabel: "Descartar cambios",
      cancelLabel: "Seguir capturando",
      tone: "destructive",
      appearance: "minimal",
    })
  }, [dirty])

  useEffect(() => {
    if (!enabled || !dirty) return
    return registerUnsavedChangesGuard(confirmarSalida)
  }, [enabled, dirty, confirmarSalida])

  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  const reload = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      setPendientes(await cargarEvaluacionesVencidas())
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudieron cargar las evaluaciones vencidas"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) void reload()
    })
    return () => { active = false }
  }, [enabled, reload])

  const abrir = useCallback(async (entry: EvaluacionVencida) => {
    const id = ++request.current
    setSelected(entry)
    setData(null)
    setError("")
    setSuccess("")
    setMotivo("")
    setLoadingDraft(true)
    try {
      const [{ data: incidencias, error: queryError }, catalogo, catalogoObjetivos] = await Promise.all([
        supabase
          .from("incidencias")
          .select("categoria, valor, notas, mes")
          .eq("numero_empleado", entry.numero),
        cargarCatalogoOrganizacional(),
        cargarCatalogoObjetivos().catch(() => null),
      ])
      if (queryError) throw queryError
      if (id !== request.current) return
      const baseDraft = crearBorradorEvaluacion(entry, entry.periodo, incidencias ?? [], entry.hito_nuevo_ingreso, catalogo, catalogoObjetivos)
      const withActas = await aplicarActasDelPeriodo(baseDraft)
      const withReglamento = await aplicarIncumplimientosReglamentoDelPeriodo(withActas)
      const draft = await aplicarRetardosDelPeriodo(withReglamento)
      if (id !== request.current) return
      setBaseline(JSON.stringify(draft))
      setData(draft)
    } catch (cause) {
      if (id !== request.current) return
      setError(describeSupabaseError(cause, "No se pudo preparar la evaluación"))
    } finally {
      if (id === request.current) setLoadingDraft(false)
    }
  }, [])

  const cerrar = useCallback(async () => {
    if (!(await confirmarSalida())) return
    ++request.current
    setSelected(null)
    setData(null)
    setError("")
    setLoadingDraft(false)
  }, [confirmarSalida])

  const guardar = useCallback(async () => {
    if (!data || !selected || saving) return
    const validation = validarEvaluacion(data)
    if (!validation.valida) {
      setError(validation.errores[0] ?? "Completa la evaluación.")
      return
    }
    if (!motivo.trim()) {
      setError("Explica el motivo de la captura tardía.")
      return
    }
    setSaving(true)
    setError("")
    try {
      await guardarEvaluacionTardia(data, motivo)
      setSuccess(`${selected.nombre} · ${selected.periodo}: evaluación guardada con registro de captura tardía.`)
      setSelected(null)
      setData(null)
      setBaseline("")
      await reload()
    } catch (cause) {
      setError(describeSupabaseError(cause, "No se pudo guardar la evaluación tardía"))
    } finally {
      setSaving(false)
    }
  }, [data, selected, saving, motivo, reload])

  return { pendientes, selected, data, setData, motivo, setMotivo, loading, loadingDraft, saving, error, success, abrir, cerrar, guardar, reload }
}
