"use client"

import { useEffect, useState } from "react"
import { hoyISO } from "@/lib/fechas"
import type { WorkspaceId } from "@/lib/navigation"
import { AUSENCIAS_EVENT } from "@/lib/reclutamiento/ausencias-datos"
import { supabase } from "@/lib/supabase/client"
import { HR_LEAVE_PATH, RECRUITMENT_CANDIDATES_PATH, SAFETY_HOME_PATH } from "@/lib/workspace-paths"

/** Trabajo pendiente de una ruta de la barra: la cifra, qué cuenta (pista y lector) y si es urgente. */
export interface ConteoBarra {
  n: number
  texto: string
  urgente?: boolean
}

// Solo cuentan (head: true): la base no devuelve filas, así cada lectura pesa unos bytes.
async function contar(consulta: PromiseLike<{ count: number | null; error: unknown }>) {
  const { count, error } = await consulta
  if (error) throw error
  return count ?? 0
}

async function leerConteos(workspace: WorkspaceId, esDev: boolean): Promise<Record<string, ConteoBarra>> {
  const hoy = hoyISO()
  if (workspace === "hr") {
    const porAutorizar = esDev
      ? await contar(supabase.from("ausencias").select("id", { count: "exact", head: true }).eq("estado", "pendiente"))
      : 0
    return {
      [HR_LEAVE_PATH]: { n: porAutorizar, texto: porAutorizar === 1 ? "1 solicitud por autorizar" : `${porAutorizar} solicitudes por autorizar` },
    }
  }
  if (workspace === "recruitment") {
    const entrevistas = await contar(supabase.from("candidatos").select("id", { count: "exact", head: true }).eq("etapa", "entrevista").eq("fecha_cita", hoy))
    return {
      [RECRUITMENT_CANDIDATES_PATH]: { n: entrevistas, texto: entrevistas === 1 ? "1 entrevista hoy" : `${entrevistas} entrevistas hoy` },
    }
  }
  if (workspace === "safety") {
    const vencidos = await contar(supabase.from("safety_findings").select("id", { count: "exact", head: true })
      .in("status", ["Abierto", "En seguimiento"]).lt("deadline", hoy))
    return { [SAFETY_HOME_PATH]: { n: vencidos, texto: vencidos === 1 ? "1 hallazgo vencido" : `${vencidos} hallazgos vencidos`, urgente: true } }
  }
  return {}
}

/**
 * Pendientes por ruta para la barra lateral (Reclutamiento: entrevistas de hoy y, para dev,
 * ausencias por autorizar; Seguridad: hallazgos vencidos). Se vuelven a contar al navegar, al
 * volver a la pestaña y cuando cambia una ausencia. Si falla, se queda lo último.
 */
export function useConteosBarra(workspace: WorkspaceId, esDev: boolean, pathname: string) {
  const [conteos, setConteos] = useState<Record<string, ConteoBarra>>({})

  useEffect(() => {
    let vigente = true
    const leer = () => {
      if (document.hidden) return
      leerConteos(workspace, esDev)
        .then(nuevos => { if (vigente) setConteos(nuevos) })
        .catch(err => console.error("No se pudieron contar los pendientes de la barra:", err))
    }
    leer()
    window.addEventListener(AUSENCIAS_EVENT, leer)
    document.addEventListener("visibilitychange", leer)
    return () => {
      vigente = false
      window.removeEventListener(AUSENCIAS_EVENT, leer)
      document.removeEventListener("visibilitychange", leer)
    }
  }, [workspace, esDev, pathname])

  return conteos
}
