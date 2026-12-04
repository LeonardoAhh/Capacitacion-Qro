import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { canAccessRoute, toAppRole } from "@/lib/constants/roles"
import { getNextBirthday, getTodayInTimeZone } from "@/lib/cumpleanos"
import { DESEMPENO } from "@/lib/desempeno/presentation"
import { SAFETY_HOME_PATH } from "@/lib/navigation"
import { TRAINING_WORKSPACE_PATH } from "@/lib/workspace-paths"

export const runtime = "nodejs"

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

/** Un pendiente real del día, con la pregunta que abre su detalle en el chat. */
export interface PendienteDia {
  id: "contratos" | "evaluaciones" | "hallazgos" | "tarjetas" | "cumpleanos"
  cantidad: number
  texto: string
  consulta: string
  /** "alerta": vencido o por vencer; "aviso": informativo (cumpleaños). */
  tono: "alerta" | "aviso"
}

export interface PulsoAsistenteResponse {
  resumenDia: { texto: string; consulta: string }
  /** Todos los pendientes del día con cantidad mayor a cero, el más urgente primero. */
  pendientes: PendienteDia[]
  globosPorRuta: Record<string, { texto: string; consulta: string }>
}

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return Response.json({ error: "Configuración incompleta." }, { status: 500 })
  }

  const cookieStore = await cookies()
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: () => {},
    },
  })

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return Response.json({ error: "No autenticado." }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  const role = toAppRole(profile?.role)
  if (role === "evaluador") {
    return Response.json({ error: "No disponible." }, { status: 403 })
  }

  const hoy = getTodayInTimeZone()
  const hoyIso = `${hoy.year}-${String(hoy.month).padStart(2, "0")}-${String(hoy.day).padStart(2, "0")}`
  const en7Dias = sumarDiasIso(hoyIso, 7)
  const en3Dias = sumarDiasIso(hoyIso, 3)
  const ahora = new Date()

  const vePlantilla = canAccessRoute(role, "/plantilla")
  const veEvals = vePlantilla || canAccessRoute(role, DESEMPENO.routes.pending)
  const veSeguridad = canAccessRoute(role, SAFETY_HOME_PATH)
  const veKanban = canAccessRoute(role, TRAINING_WORKSPACE_PATH)
  const veCumple = canAccessRoute(role, "/cumpleanos")

  const [empRes, ingRes, safeRes, kanbanRes] = await Promise.all([
    vePlantilla || veEvals || veCumple
      ? supabase.from("employees").select("numero, fecha_nacimiento").limit(2000)
      : Promise.resolve({ data: null }),
    vePlantilla || veEvals || veCumple
      ? supabase
          .from("nuevo_ingreso")
          .select("numero, tipo_contrato, termino_contrato, eval_1_fecha, eval_1_calificacion, eval_2_fecha, eval_2_calificacion, eval_3_fecha, eval_3_calificacion, fecha_nacimiento")
          .limit(2000)
      : Promise.resolve({ data: null }),
    veSeguridad
      ? supabase
          .from("safety_findings")
          .select("status, deadline, finding_date")
          .neq("status", "Cerrado")
          .limit(1000)
      : Promise.resolve({ data: null }),
    veKanban
      ? supabase
          .from("kanban_tarjetas")
          .select("fecha_limite, responsable_id, colaboradores")
          .neq("estado", "concluido")
          .not("fecha_limite", "is", null)
          .lte("fecha_limite", en3Dias)
          .limit(500)
      : Promise.resolve({ data: null }),
  ])

  const employees = (empRes.data ?? []) as Array<{ numero: string | null; fecha_nacimiento: string | null }>
  const ingresos = (ingRes.data ?? []) as Array<{
    numero: string | null
    tipo_contrato: string | null
    termino_contrato: string | null
    eval_1_fecha: string | null
    eval_1_calificacion: number | null
    eval_2_fecha: string | null
    eval_2_calificacion: number | null
    eval_3_fecha: string | null
    eval_3_calificacion: number | null
    fecha_nacimiento: string | null
  }>

  const activos = new Set(employees.flatMap(e => (e.numero ? [e.numero] : [])))

  let contratosAlerta = 0
  let evalsVencidas = 0
  for (const row of ingresos) {
    if (row.tipo_contrato === "Indeterminado") continue
    if (row.numero && !activos.has(row.numero)) continue
    if (vePlantilla && row.termino_contrato && row.termino_contrato <= en7Dias) {
      contratosAlerta += 1
    }
    if (veEvals) {
      if (row.eval_1_calificacion == null && row.eval_1_fecha && row.eval_1_fecha < hoyIso) evalsVencidas += 1
      if (row.eval_2_calificacion == null && row.eval_2_fecha && row.eval_2_fecha < hoyIso) evalsVencidas += 1
      if (row.eval_3_calificacion == null && row.eval_3_fecha && row.eval_3_fecha < hoyIso) evalsVencidas += 1
    }
  }

  let hallazgosVencidos = 0
  for (const f of (safeRes.data ?? []) as Array<{ status: string | null; deadline: string | null; finding_date: string | null }>) {
    if (!f.finding_date || !f.deadline) continue
    const dias = PLAZO_DIAS[normalizar(f.deadline)]
    if (dias === undefined) continue
    if (sumarDiasIso(f.finding_date, dias) < hoyIso) hallazgosVencidos += 1
  }

  let tarjetasMias = 0
  for (const k of (kanbanRes.data ?? []) as Array<{ fecha_limite: string | null; responsable_id: string | null; colaboradores: string[] | null }>) {
    if (k.responsable_id === user.id || (k.colaboradores ?? []).includes(user.id)) {
      tarjetasMias += 1
    }
  }

  let cumpleProximos = 0
  if (veCumple) {
    const vistos = new Set<string>()
    for (const p of [...employees, ...ingresos]) {
      if (!p.fecha_nacimiento) continue
      const key = p.numero ? `n:${p.numero}` : `f:${p.fecha_nacimiento}`
      if (vistos.has(key)) continue
      vistos.add(key)
      const next = getNextBirthday(p.fecha_nacimiento, ahora)
      if (next && next.diasParaCumpleanios <= 3) cumpleProximos += 1
    }
  }

  const partesResumen: string[] = []
  const partesConsulta: string[] = []
  if (contratosAlerta > 0) {
    partesResumen.push(`${contratosAlerta} ${contratosAlerta === 1 ? "contrato vence pronto" : "contratos vencen pronto"}`)
    partesConsulta.push("contratos próximos a vencer o vencidos")
  }
  if (evalsVencidas > 0) {
    partesResumen.push(`${evalsVencidas} ${evalsVencidas === 1 ? "evaluación vencida" : "evaluaciones vencidas"}`)
    partesConsulta.push("evaluaciones de nuevo ingreso vencidas")
  }
  if (hallazgosVencidos > 0) {
    partesResumen.push(`${hallazgosVencidos} ${hallazgosVencidos === 1 ? "hallazgo vencido" : "hallazgos vencidos"}`)
    partesConsulta.push("hallazgos de seguridad vencidos")
  }
  if (partesResumen.length < 2 && tarjetasMias > 0) {
    partesResumen.push(`${tarjetasMias} ${tarjetasMias === 1 ? "tarjeta por vencer" : "tarjetas por vencer"}`)
    partesConsulta.push("mis tarjetas de Kanban próximas a vencer")
  }
  if (partesResumen.length === 0 && cumpleProximos > 0) {
    partesResumen.push(`${cumpleProximos} ${cumpleProximos === 1 ? "cumpleaños cercano" : "cumpleaños cercanos"}`)
    partesConsulta.push("quién cumple años en los próximos días")
  }

  const pendientes: PendienteDia[] = [
    { id: "contratos" as const, cantidad: contratosAlerta, tono: "alerta" as const,
      texto: contratosAlerta === 1 ? "contrato a prueba por vencer" : "contratos a prueba por vencer",
      consulta: "¿A quién se le vence contrato pronto o ya venció?" },
    { id: "evaluaciones" as const, cantidad: evalsVencidas, tono: "alerta" as const,
      texto: evalsVencidas === 1 ? "evaluación de nuevo ingreso vencida" : "evaluaciones de nuevo ingreso vencidas",
      consulta: "¿Qué evaluaciones de nuevo ingreso están vencidas?" },
    { id: "hallazgos" as const, cantidad: hallazgosVencidos, tono: "alerta" as const,
      texto: hallazgosVencidos === 1 ? "hallazgo con plazo vencido" : "hallazgos con plazo vencido",
      consulta: "Muéstrame los hallazgos de Safe Walk vencidos." },
    { id: "tarjetas" as const, cantidad: tarjetasMias, tono: "alerta" as const,
      texto: tarjetasMias === 1 ? "tarjeta tuya de Kanban por vencer" : "tarjetas tuyas de Kanban por vencer",
      consulta: "¿Qué tarjetas mías de Kanban están vencidas o por vencer?" },
    { id: "cumpleanos" as const, cantidad: cumpleProximos, tono: "aviso" as const,
      texto: cumpleProximos === 1 ? "cumpleaños en los próximos 3 días" : "cumpleaños en los próximos 3 días",
      consulta: "¿Quién cumple años en los próximos 7 días?" },
  ].filter(item => item.cantidad > 0)

  const resumenDia = partesResumen.length > 0
    ? {
        texto: partesResumen.slice(0, 2).join(" · "),
        consulta: `Muéstrame el detalle de ${partesConsulta.slice(0, 2).join(" y ")}.`,
      }
    : {
        texto: "Todo al día sin vencimientos urgentes",
        consulta: "¿Cómo va el cumplimiento general de capacitación?",
      }

  const globosPorRuta: Record<string, { texto: string; consulta: string }> = {}
  if (contratosAlerta > 0) {
    globosPorRuta["/plantilla"] = {
      texto: contratosAlerta === 1
        ? "Hay 1 contrato a prueba por vencer o vencido"
        : `Hay ${contratosAlerta} contratos a prueba por vencer o vencidos`,
      consulta: "¿A quién se le vence contrato pronto o ya venció?",
    }
  } else if (evalsVencidas > 0) {
    globosPorRuta["/plantilla"] = {
      texto: `Hay ${evalsVencidas} ${evalsVencidas === 1 ? "evaluación de ingreso vencida" : "evaluaciones de ingreso vencidas"}`,
      consulta: "¿Qué evaluaciones de nuevo ingreso están vencidas?",
    }
  }

  if (evalsVencidas > 0) {
    const alertaEval = {
      texto: `Hay ${evalsVencidas} ${evalsVencidas === 1 ? "evaluación de nuevo ingreso vencida" : "evaluaciones de nuevo ingreso vencidas"}`,
      consulta: "¿Qué evaluaciones de nuevo ingreso están vencidas?",
    }
    globosPorRuta["/pendientes"] = alertaEval
    globosPorRuta["/desempeno"] = alertaEval
  }

  if (hallazgosVencidos > 0) {
    globosPorRuta["/ehs"] = {
      texto: `Hay ${hallazgosVencidos} ${hallazgosVencidos === 1 ? "hallazgo con plazo vencido" : "hallazgos con plazo vencido"}`,
      consulta: "Muéstrame los hallazgos de Safe Walk vencidos.",
    }
  }

  if (tarjetasMias > 0) {
    globosPorRuta["/kanban"] = {
      texto: `Tienes ${tarjetasMias} ${tarjetasMias === 1 ? "tarjeta próxima a vencer" : "tarjetas próximas a vencer"}`,
      consulta: "¿Qué tarjetas mías de Kanban están vencidas o por vencer?",
    }
  }

  if (cumpleProximos > 0) {
    globosPorRuta["/cumpleanos"] = {
      texto: `Hay ${cumpleProximos} ${cumpleProximos === 1 ? "cumpleaños en los próximos 3 días" : "cumpleaños en los próximos 3 días"}`,
      consulta: "¿Quién cumple años en los próximos 7 días?",
    }
  }

  if (partesResumen.length > 0) {
    globosPorRuta["/inicio"] = {
      texto: resumenDia.texto,
      consulta: resumenDia.consulta,
    }
  }

  const body: PulsoAsistenteResponse = { resumenDia, pendientes, globosPorRuta }
  return Response.json(body, { headers: { "Cache-Control": "private, max-age=60" } })
}
