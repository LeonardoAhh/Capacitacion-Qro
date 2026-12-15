"use client"

import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import {
  isExpiredJwtError,
  prepareBrowserSession,
  refreshOrClearBrowserSession,
} from "@/lib/supabase/browser-session"

async function readMaintenanceMode() {
  let result = await supabase
    .from("system_settings")
    .select("*")
    .eq("id", "maintenance_mode")
    .maybeSingle()

  if (isExpiredJwtError(result.error)) {
    await refreshOrClearBrowserSession()
    result = await supabase
      .from("system_settings")
      .select("*")
      .eq("id", "maintenance_mode")
      .maybeSingle()
  }

  return result
}

export type MaintenanceVariant = "maintenance" | "outage"

type MaintenanceSnapshot = {
  isMaintenance: boolean
  variant: MaintenanceVariant
  endsAt: string | null
}

function parseSnapshot(row: { value?: unknown; maintenance_ends_at?: string | null }): MaintenanceSnapshot {
  const val = row.value
  const isOutage = val === "outage"
  const isMaintenance = isOutage || val === true || val === "true" || val === "maintenance"
  return {
    isMaintenance,
    variant: isOutage ? "outage" : "maintenance",
    endsAt: row.maintenance_ends_at ?? null,
  }
}

let cachedSnapshot: MaintenanceSnapshot | null = null
const listeners = new Set<(snapshot: MaintenanceSnapshot) => void>()

function publishSnapshot(next: MaintenanceSnapshot) {
  cachedSnapshot = next
  listeners.forEach(listener => listener(next))
}

export function useMaintenanceMode() {
  const [isMaintenance, setIsMaintenance] = useState(() => cachedSnapshot?.isMaintenance ?? false)
  const [variant, setVariant] = useState<MaintenanceVariant>(() => cachedSnapshot?.variant ?? "maintenance")
  const [loading, setLoading] = useState(() => cachedSnapshot === null)
  const [endsAt, setEndsAt] = useState<string | null>(() => cachedSnapshot?.endsAt ?? null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true

    const onSnapshot = (next: MaintenanceSnapshot) => {
      if (!mounted) return
      setIsMaintenance(next.isMaintenance)
      setVariant(next.variant)
      setEndsAt(next.endsAt)
      setLoading(false)
    }
    listeners.add(onSnapshot)
    if (cachedSnapshot) onSnapshot(cachedSnapshot)

    // Obtener estado inicial
    const fetchState = async () => {
      try {
        await prepareBrowserSession()
        const { data, error } = await readMaintenanceMode()
        
        if (error) {
          console.error("Supabase error [maintenance_mode]:", error.message || error.toString(), error)
          return
        }

        if (mounted && data) {
          publishSnapshot(parseSnapshot(data))
        }
      } catch (err) {
        console.error("Error fetching maintenance mode:", err)
      } finally {
        if (mounted) setLoading(false)
      }
    }

    let channel: ReturnType<typeof supabase.channel> | null = null
    let poll: number | null = null

    const initialize = async () => {
      await fetchState()
      if (!mounted) return

      // Crear Realtime después de renovar la sesión evita suscribirlo con un JWT vencido.
      const channelName = `maintenance_mode_${Math.random().toString(36).substring(2)}`
      channel = supabase
        .channel(channelName)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "system_settings", filter: "id=eq.maintenance_mode" },
          (payload) => {
            if (mounted) {
              publishSnapshot(parseSnapshot(payload.new))
            }
          }
        )
        .subscribe()

      // Con la pestaña oculta no lee; al volver, el evento focus lo pone al día.
      poll = window.setInterval(() => { if (!document.hidden) void fetchState() }, 30_000)
    }

    void initialize()

    // Reintentar también cuando Realtime no esté disponible.
    window.addEventListener("focus", fetchState)

    return () => {
      mounted = false
      listeners.delete(onSnapshot)
      if (poll !== null) window.clearInterval(poll)
      window.removeEventListener("focus", fetchState)
      if (channel) void supabase.removeChannel(channel)
    }
  }, [])

  const toggleMaintenance = async (active: boolean, durationSeconds?: number, nextVariant: MaintenanceVariant = "maintenance") => {
    setSaveError(null)
    const needsDuration = active && nextVariant === "maintenance"
    if (needsDuration && (durationSeconds === undefined || !Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 365 * 86400)) return false
    setSaving(true)
    try {
      await prepareBrowserSession()
      const deadline = needsDuration ? new Date(Date.now() + durationSeconds! * 1000).toISOString() : null
      const storedValue = active ? (nextVariant === "outage" ? "outage" : true) : false
      const { data, error } = await supabase
        .from("system_settings")
        .update({ value: storedValue, maintenance_ends_at: deadline })
        .eq("id", "maintenance_mode")
        .select("*")
        .single()
      
      if (error) {
        throw error
      }
      publishSnapshot(parseSnapshot(data))
      return true
    } catch (err) {
      const error = err as { code?: string; message?: string }
      const missingColumn = error?.code === "42703" || error?.code === "PGRST204"
      const message = missingColumn
        ? "Falta la columna del contador en Supabase. Ejecuta la migración 20260904_maintenance_countdown.sql en el proyecto conectado a esta aplicación."
        : error?.code === "PGRST116"
          ? "No se actualizó el mantenimiento. Verifica que exista el registro maintenance_mode y que tu cuenta tenga permiso para modificarlo."
          : describeSupabaseError(err, "No se pudo guardar el mantenimiento")
      setSaveError(message)
      console.error(`Error updating maintenance mode: [${error?.code ?? "unknown"}] ${error?.message || message}`)
      return false
    } finally {
      setSaving(false)
    }
  }

  return { isMaintenance, variant, endsAt, loading, saving, saveError, toggleMaintenance }
}
