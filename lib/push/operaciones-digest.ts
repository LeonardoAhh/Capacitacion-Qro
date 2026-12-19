import type { SupabaseClient } from "@supabase/supabase-js"
import { APP_ROLES, ROLE_POLICIES, rolesWithRoute } from "@/lib/constants/roles"
import { claimDigest, releaseDigest, sendPush, type DigestResult, type PushConfig, type PushSubscriptionRow } from "@/lib/push/send"
import { loadServerRows } from "@/lib/supabase/server-pagination"
import { HR_EMPLOYEES_PATH, SAFETY_HOME_PATH } from "@/lib/workspace-paths"

const PLAZO_DIAS: Record<string, number> = {
  "correccion inmediata": 0,
  "1 semana": 7,
  "15 dias": 15,
}

const normalizar = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()

const sumarDiasIso = (iso: string, dias: number) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10)
}

/**
 * Recordatorio diario para quienes administran Plantilla cuando hay contratos
 * a prueba vencidos o por vencer en los próximos 7 días.
 */
export async function enviarVencimientosContratos(
  db: SupabaseClient,
  config: PushConfig,
  subscriptionsByUser: Map<string, PushSubscriptionRow[]>,
  hoy: string,
): Promise<DigestResult[]> {
  const rolesPlantilla = APP_ROLES.filter(r => ROLE_POLICIES[r].canEdit)
  const limiteProximo = sumarDiasIso(hoy, 7)

  const [miembros, empleados, ingresos] = await Promise.all([
    loadServerRows<{ user_id: string }>((from, to) =>
      db.from("profiles").select("user_id").in("role", rolesPlantilla).order("user_id").range(from, to),
    ),
    loadServerRows<{ numero: string | null }>((from, to) =>
      db.from("employees").select("numero").order("id").range(from, to),
    ),
    loadServerRows<{ numero: string | null; nombre: string; tipo_contrato: string | null; termino_contrato: string | null }>((from, to) =>
      db
        .from("nuevo_ingreso")
        .select("numero,nombre,tipo_contrato,termino_contrato")
        .neq("tipo_contrato", "Indeterminado")
        .not("termino_contrato", "is", null)
        .lte("termino_contrato", limiteProximo)
        .order("termino_contrato")
        .order("id")
        .range(from, to),
    ),
  ])

  const activos = new Set(empleados.flatMap(e => (e.numero ? [e.numero] : [])))
  const vigentes = ingresos.filter(r => !r.numero || activos.has(r.numero))
  if (!vigentes.length) return []

  const vencidos = vigentes.filter(r => r.termino_contrato! < hoy).length
  const proximos = vigentes.length - vencidos
  const body =
    vigentes.length === 1
      ? vigentes[0].nombre
      : [
          vencidos && `${vencidos} ${vencidos === 1 ? "vencido" : "vencidos"}`,
          proximos && `${proximos} en los próximos 7 días`,
        ]
          .filter(Boolean)
          .join(" · ")

  const usuarios = [...new Set(miembros.map(m => m.user_id))]
  return Promise.all(
    usuarios.map(async userId => {
      const subscriptions = subscriptionsByUser.get(userId) ?? []
      if (!subscriptions.length) return { sent: 0, expired: 0, failed: 0, skipped: 1 }

      const claim = { ref_id: userId, ref_type: "contratos_vence", days_before: 0, sent_at: hoy }
      if (!(await claimDigest(db, claim))) return { sent: 0, expired: 0, failed: 0, skipped: 1 }

      const payload = JSON.stringify({
        title: "Contratos a prueba",
        body,
        url: HR_EMPLOYEES_PATH,
        tag: `contratos-${hoy}`,
      })
      const result = await sendPush(db, subscriptions, payload, config)
      if (!result.sent) await releaseDigest(db, claim)
      return { ...result, skipped: 0 }
    }),
  )
}

/**
 * Recordatorio diario para el equipo de Seguridad e Higiene cuando hay
 * hallazgos abiertos o en seguimiento con plazo vencido.
 */
export async function enviarHallazgosVencidos(
  db: SupabaseClient,
  config: PushConfig,
  subscriptionsByUser: Map<string, PushSubscriptionRow[]>,
  hoy: string,
): Promise<DigestResult[]> {
  const [miembros, hallazgos] = await Promise.all([
    loadServerRows<{ user_id: string }>((from, to) =>
      db.from("profiles").select("user_id").in("role", rolesWithRoute(SAFETY_HOME_PATH)).order("user_id").range(from, to),
    ),
    loadServerRows<{ title: string; status: string; deadline: string | null; finding_date: string }>((from, to) =>
      db
        .from("safety_findings")
        .select("title,status,deadline,finding_date")
        .neq("status", "Cerrado")
        .not("deadline", "is", null)
        .order("finding_date")
        .order("id")
        .range(from, to),
    ),
  ])

  const vencidos = hallazgos.filter(h => {
    const dias = h.deadline ? PLAZO_DIAS[normalizar(h.deadline)] : undefined
    return dias !== undefined && sumarDiasIso(h.finding_date, dias) < hoy
  })
  if (!vencidos.length) return []

  const body =
    vencidos.length === 1
      ? vencidos[0].title
      : `${vencidos.length} hallazgos sin cerrar pasaron su fecha límite`

  const usuarios = [...new Set(miembros.map(m => m.user_id))]
  return Promise.all(
    usuarios.map(async userId => {
      const subscriptions = subscriptionsByUser.get(userId) ?? []
      if (!subscriptions.length) return { sent: 0, expired: 0, failed: 0, skipped: 1 }

      const claim = { ref_id: userId, ref_type: "hallazgos_vencidos", days_before: 0, sent_at: hoy }
      if (!(await claimDigest(db, claim))) return { sent: 0, expired: 0, failed: 0, skipped: 1 }

      const payload = JSON.stringify({
        title: "Hallazgos vencidos · Safe Walk",
        body,
        url: SAFETY_HOME_PATH,
        tag: `hallazgos-${hoy}`,
      })
      const result = await sendPush(db, subscriptions, payload, config)
      if (!result.sent) await releaseDigest(db, claim)
      return { ...result, skipped: 0 }
    }),
  )
}
