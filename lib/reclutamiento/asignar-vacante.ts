import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import type { KanbanMiembro } from "@/lib/kanban"
import type { Vacante } from "@/lib/reclutamiento/vacantes"

/** Vacante abierta en el tablero de Reclutamiento, por puesto de la plantilla. */
export interface VacanteAsignada { id: string; plantilla_id: string; responsable_id: string | null }

/** Tarjetas Vacante no concluidas del tablero de Reclutamiento y quiénes pueden recibirlas. */
export async function cargarAsignaciones(): Promise<{ asignadas: VacanteAsignada[]; miembros: KanbanMiembro[] }> {
  const [tarjetas, miembros] = await Promise.all([
    supabase.from("kanban_tarjetas").select("id, plantilla_id, responsable_id")
      .eq("tablero", "reclutamiento").eq("tipo", "vacante").neq("estado", "concluido").not("plantilla_id", "is", null),
    supabase.rpc("kanban_miembros", { p_tablero: "reclutamiento" }),
  ])
  const error = tarjetas.error ?? miembros.error
  if (error) throw error
  return {
    asignadas: (tarjetas.data ?? []) as VacanteAsignada[],
    miembros: ((miembros.data ?? []) as KanbanMiembro[]).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
  }
}

/**
 * Crea la tarjeta Vacante del puesto, asignada a la persona; devuelve el error para mostrarlo. La base
 * guarda título y descripción en mayúsculas, como el resto del Kanban.
 */
export async function asignarVacante(vacante: Vacante, responsableId: string, fechaLimite: string | null): Promise<string | null> {
  const { error } = await supabase.from("kanban_tarjetas").insert({
    tablero: "reclutamiento",
    tipo: "vacante",
    estado: "por_hacer",
    prioridad: "media",
    titulo: `${vacante.puesto} · ${vacante.area.name}`,
    descripcion: `Cubrir el puesto en ${vacante.departamento} › ${vacante.area.name}.`,
    responsable_id: responsableId,
    fecha_inicio: null,
    fecha_limite: fechaLimite,
    repeticion: "ninguna",
    colaboradores: [],
    plantilla_id: vacante.id,
  })
  return error ? describeSupabaseError(error, "No se pudo asignar la vacante") : null
}
