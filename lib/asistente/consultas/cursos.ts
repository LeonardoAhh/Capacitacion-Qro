import { normalizar } from "./base"

/**
 * Cursos del catálogo que coinciden con lo que escribió la persona: primero el nombre exacto,
 * luego el que lo contiene y al final los que tienen todas sus palabras.
 */
export function buscarCursos<T extends { name: string }>(cursos: readonly T[], filtro: string): T[] {
  const needle = normalizar(filtro)
  if (!needle) return []
  const exactos = cursos.filter(c => normalizar(c.name) === needle)
  if (exactos.length) return exactos
  const contienen = cursos.filter(c => normalizar(c.name).includes(needle))
  if (contienen.length) return contienen
  const tokens = palabrasClave(filtro)
  return tokens.length ? cursos.filter(c => tokens.every(tok => normalizar(c.name).includes(tok))) : []
}

/** Palabras de dos letras o más, sin acentos ni mayúsculas. */
export const palabrasClave = (texto: string) => normalizar(texto).split(/\s+/).filter(t => t.length >= 2)

/** Cursos con alguna palabra en común, para sugerir cuando no hubo coincidencia. */
export function cursosParecidos<T extends { name: string }>(cursos: readonly T[], filtro: string, limite = 8): T[] {
  const tokens = palabrasClave(filtro).filter(tok => tok.length >= 3)
  return cursos.filter(c => tokens.some(tok => normalizar(c.name).includes(tok))).slice(0, limite)
}
