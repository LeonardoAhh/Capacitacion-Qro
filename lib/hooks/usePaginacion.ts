"use client"

import { useState } from "react"

/**
 * Hoja actual de una lista. Si la lista se acorta (recarga o filtro), la hoja se
 * ajusta a la última disponible sin reiniciar el estado.
 */
export function usePaginacion<T>(items: readonly T[], pageSize: number) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  return {
    total: items.length,
    rows: items.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    page: currentPage,
    totalPages,
    setPage,
  }
}
