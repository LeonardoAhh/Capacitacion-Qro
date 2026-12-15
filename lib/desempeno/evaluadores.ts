import {
  DEPARTAMENTO_SIN_ASIGNAR,
  getDepartamentoByPuesto,
  normalizeDepartamento,
} from "@/lib/catalogo"
import type { CatalogoOrganizacional } from "@/lib/catalogos/organizacion-base"
import { mismoNombre } from "@/lib/types/desempeno"

export interface GrupoEvaluadores {
  grupo: string
  evaluadores: string[]
}

/** Quita a la persona evaluada: por número si el evaluador está ligado a Plantilla, si no por nombre. */
function sinPersona(grupos: GrupoEvaluadores[], catalogo: CatalogoOrganizacional, nombre?: string | null, numero?: string | null): GrupoEvaluadores[] {
  if (!nombre && !numero) return grupos
  const esElla = (evaluador: string) => {
    const numeroEvaluador = catalogo.numeroPorEvaluador[evaluador]
    return (numero != null && numeroEvaluador === numero) || mismoNombre(evaluador, nombre)
  }
  return grupos
    .map(({ grupo, evaluadores }) => ({ grupo, evaluadores: evaluadores.filter(item => !esElla(item)) }))
    .filter(({ evaluadores }) => evaluadores.length > 0)
}

/**
 * Evaluadores disponibles para un puesto: primero los grupos de su
 * departamento y después los generales (Dirección, Gerencia). Nunca incluye
 * a la persona evaluada. Si su departamento no tiene grupo (o la única
 * evaluadora es ella misma), solo los generales. Devuelve el catálogo completo
 * si el puesto no tiene departamento, si no queda ningún grupo o si `actual`
 * quedaría fuera de la lista filtrada.
 */
export function getGruposEvaluadores({ catalogo, puesto, evaluado, numeroEvaluado, actual }: {
  catalogo: CatalogoOrganizacional
  puesto?: string | null
  evaluado?: string | null
  numeroEvaluado?: string | null
  actual?: string | null
}): GrupoEvaluadores[] {
  const grupos = Object.entries(catalogo.gruposEvaluadores)
    .map(([grupo, evaluadores]) => ({ grupo, evaluadores }))
  const todos = sinPersona(grupos, catalogo, evaluado, numeroEvaluado)
  const departamento = getDepartamentoByPuesto(puesto, catalogo)
  if (departamento === DEPARTAMENTO_SIN_ASIGNAR) return todos

  const objetivo = normalizeDepartamento(departamento)
  const destinoDe = (grupo: string) => catalogo.departamentoPorGrupo[grupo]
  const propios = todos.filter(({ grupo }) => {
    const destino = destinoDe(grupo)
    return destino != null && normalizeDepartamento(destino) === objetivo
  })
  const generales = todos.filter(({ grupo }) => destinoDe(grupo) === null)
  // Sin grupo propio (o si la persona es la única evaluadora de su departamento): solo los generales.
  const filtrados = [...propios, ...generales]
  if (!filtrados.length) return todos
  if (actual && !filtrados.some(({ evaluadores }) => evaluadores.includes(actual))) return todos
  return filtrados
}
