"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import {
  CATALOGO_ORGANIZACIONAL_EVENT,
  CATALOGO_VACIO,
  cargarCatalogoOrganizacional,
  catalogoEnCache,
  type CatalogoOrganizacional,
} from "@/lib/catalogos/organizacion-base"
import { describeSupabaseError } from "@/lib/supabase/errors"

/**
 * Departamentos, áreas, puestos, jefes y evaluadores leídos de la base. Se descarga una vez y
 * se comparte entre pantallas unos minutos; mientras carga entrega un catálogo vacío.
 * Se vuelve a leer cuando alguien llama a invalidarCatalogoOrganizacional().
 */
export function useCatalogoOrganizacional() {
  const [catalogo, setCatalogo] = useState<CatalogoOrganizacional>(() => catalogoEnCache() ?? CATALOGO_VACIO)
  const [loading, setLoading] = useState(() => catalogoEnCache() === null)
  const [error, setError] = useState<string | null>(null)
  const montado = useRef(true)

  // Solo cambia el estado después del await.
  const cargar = useCallback(async (forzar: boolean) => {
    try {
      const resultado = await cargarCatalogoOrganizacional(forzar)
      if (!montado.current) return
      setCatalogo(resultado)
      setError(null)
    } catch (err: unknown) {
      if (montado.current) setError(describeSupabaseError(err, "No se pudo cargar el catálogo de la organización"))
    } finally {
      if (montado.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    montado.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cargar solo cambia el estado después de un await; el análisis no lo distingue.
    if (catalogoEnCache() === null) void cargar(false)
    const alCambiar = () => { void cargar(false) }
    window.addEventListener(CATALOGO_ORGANIZACIONAL_EVENT, alCambiar)
    return () => {
      montado.current = false
      window.removeEventListener(CATALOGO_ORGANIZACIONAL_EVENT, alCambiar)
    }
  }, [cargar])

  const recargar = useCallback(() => {
    setError(null)
    return cargar(true)
  }, [cargar])

  return { catalogo, loading, error, recargar }
}
