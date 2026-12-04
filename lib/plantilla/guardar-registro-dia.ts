import { supabase } from "@/lib/supabase/client"
import { describeSupabaseError } from "@/lib/supabase/errors"
import { textosRegistro, type RegistroPorDiaConfig, type ValoresDia } from "@/lib/plantilla/registros-por-dia"

/**
 * Guarda el total de un día (retardo, omisión o incumplimiento) con la RPC del tipo. `anterior` es lo
 * que había ese día: la base lo compara para no pisar una captura hecha al mismo tiempo.
 * La usan la captura de Incidencias y las confirmaciones del asistente.
 */
export async function guardarRegistroDia(
  config: RegistroPorDiaConfig,
  numeroEmpleado: string,
  fecha: string,
  valores: ValoresDia,
  anterior: ValoresDia | null,
): Promise<{ success: true } | { success: false; error: string }> {
  try {
    // Con tipos, la cantidad la calcula la base a partir de los tipos marcados.
    const { error } = await supabase.rpc(config.rpcRegistrar, {
      p_numero_empleado: numeroEmpleado,
      p_fecha: fecha,
      p_cantidad_anterior: anterior?.cantidad ?? null,
      ...(config.tipos
        ? { p_tipos: valores.tipos ?? [], p_tipos_anteriores: anterior ? anterior.tipos ?? [] : null }
        : { p_cantidad: valores.cantidad }),
      ...(config.conMinutos ? { p_minutos: valores.minutos, p_minutos_anterior: anterior?.minutos ?? null } : {}),
    })
    if (error) throw error
    return { success: true }
  } catch (caught) {
    return { success: false, error: describeSupabaseError(caught, `No se pudo guardar ${textosRegistro(config).elSingular}`) }
  }
}
