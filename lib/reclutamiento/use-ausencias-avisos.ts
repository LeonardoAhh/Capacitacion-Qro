"use client"

import { useCallback, useEffect, useState } from "react"
import { AUSENCIAS_EVENT, ausenciasVistasHasta, avisosAusencias } from "@/lib/reclutamiento/ausencias-datos"
import type { Ausencia } from "@/lib/reclutamiento/ausencias"

/**
 * Avisos de Ausencias para la campana: dev ve cuántas esperan autorización y cada quien el resultado
 * de las suyas desde su última visita a Ausencias. Se actualiza al cambiar una solicitud.
 */
export function useAusenciasAvisos(usuarioId: string | null, esDev: boolean, activo: boolean) {
  const [porAutorizar, setPorAutorizar] = useState(0)
  const [resueltas, setResueltas] = useState<Ausencia[]>([])
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    if (!usuarioId || !activo) return
    try {
      const avisos = await avisosAusencias(usuarioId, esDev, ausenciasVistasHasta(usuarioId))
      setPorAutorizar(avisos.porAutorizar)
      setResueltas(avisos.resueltas)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los avisos de ausencias")
    }
  }, [usuarioId, esDev, activo])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
    void cargar()
    const alCambiar = () => void cargar()
    window.addEventListener(AUSENCIAS_EVENT, alCambiar)
    return () => window.removeEventListener(AUSENCIAS_EVENT, alCambiar)
  }, [cargar])

  return { porAutorizar, resueltas, error, cargar }
}
