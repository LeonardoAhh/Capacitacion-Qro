"use client"

import { useEffect, useSyncExternalStore } from "react"

/**
 * ¿Hay una página del sistema ya cargada en pantalla? El asistente vive en el layout general y no
 * sabe si la página es real o una pantalla de carga (post-login, cargando espacio, cerrando sesión,
 * offline, 404). Dashboard la marca solo cuando muestra su contenido.
 */
let paginasListas = 0
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach(oyente => oyente())

function suscribir(oyente: () => void) {
  oyentes.add(oyente)
  return () => { oyentes.delete(oyente) }
}

/** Marca la página como lista mientras `lista` sea true y el componente siga montado. */
export function useMarcarPaginaLista(lista: boolean) {
  useEffect(() => {
    if (!lista) return
    paginasListas += 1
    avisar()
    return () => {
      paginasListas -= 1
      avisar()
    }
  }, [lista])
}

/** true solo con una página del sistema cargada en pantalla. */
export function usePaginaLista(): boolean {
  return useSyncExternalStore(suscribir, () => paginasListas > 0, () => false)
}
