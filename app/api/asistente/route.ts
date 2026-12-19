import { createServerClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { z } from "zod"
import { toAppRole, type AppRole } from "@/lib/constants/roles"
import { construirSystemPrompt, type ModoAsistente, type WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { normalizarPreferenciasAsistente, type PreferenciasAsistente } from "@/lib/asistente/preferencias"
import { ejecutarHerramienta, etiquetaHerramienta, herramientasParaRol } from "@/lib/asistente/herramientas"
import { herramientasDelTema } from "@/lib/asistente/temas-herramientas"

export const runtime = "nodejs"
/** Tope de la función en Vercel: varias rondas de consultas caben de sobra; más que esto ya no ayuda. */
export const maxDuration = 120

const CANDIDATOS_POR_MODO: Record<ModoAsistente, readonly string[]> = {
  // Solo alias "-latest": siguen al modelo vigente. Los 2.5 fijos ya no se ofrecen a cuentas nuevas
  // (404) y gastaban un intento antes de llegar a uno que responde.
  rapido: ["gemini-flash-lite-latest", "gemini-flash-latest"],
  equilibrado: ["gemini-flash-latest", "gemini-flash-lite-latest"],
  profundo: ["gemini-pro-latest", "gemini-flash-latest", "gemini-flash-lite-latest"],
}
const LIMITE_POR_MINUTO = 20
const VENTANA_MS = 60_000
const MAX_MENSAJES = 16
const MAX_RONDAS_HERRAMIENTAS = 5

/**
 * Lo único que ve la persona cuando algo falla: una frase corta, sin códigos, nombres de servicios
 * ni configuración. El detalle técnico va a los registros del servidor. Cuando se puede repetir,
 * el chat pone "Reintentar" al lado, así que la frase no lo repite.
 */
const AVISOS = {
  sesion: "Tu sesión terminó. Vuelve a iniciar sesión.",
  sinAcceso: "El asistente no está disponible para tu cuenta.",
  noDisponible: "El asistente no está disponible por ahora.",
  muchasPreguntas: "Hiciste varias preguntas seguidas. En un minuto puedes continuar.",
  saturado: "Hay muchas consultas en este momento. Inténtalo de nuevo en unos segundos.",
  lento: "No alcancé a terminar la respuesta.",
  sinRespuesta: "No pude responder ahora.",
  preguntaIlegible: "No pude leer tu pregunta. Escríbela de nuevo.",
  incompleta: "No pude terminar la respuesta.",
} as const
/**
 * Tiempo máximo para que un modelo empiece a responder. Si no llega nada, se pasa al siguiente
 * candidato en lugar de dejar a la persona esperando. El modo profundo razona antes de escribir.
 */
const PRIMER_DATO_MS: Record<ModoAsistente, number> = { rapido: 20_000, equilibrado: 25_000, profundo: 60_000 }
/** Modelos que rechazaron el ajuste de razonamiento; se les llama sin él. */
const modelosSinAjusteDeRazonamiento = new Set<string>()

/**
 * Fuera del modo profundo, los modelos Flash responden sin razonar antes: elegir la consulta y
 * redactar con datos reales no lo necesita, y ese razonamiento oculto era la espera más larga.
 */
function ajusteDeRazonamiento(modelo: string, modo: ModoAsistente) {
  if (modo === "profundo" || modelosSinAjusteDeRazonamiento.has(modelo)) return undefined
  return { thinkingBudget: 0 }
}

/**
 * Espera el primer fragmento de la respuesta como máximo `ms`. Si llega, devuelve una respuesta
 * equivalente que empieza con ese fragmento; si no, cancela la llamada y devuelve null.
 */
async function esperarPrimerDato(res: Response, cancelar: AbortController, ms: number): Promise<Response | null> {
  const reader = res.body!.getReader()
  let timer: ReturnType<typeof setTimeout> | undefined
  const primero = await Promise.race([
    reader.read(),
    new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ms) }),
  ])
  clearTimeout(timer)
  if (primero === null) {
    cancelar.abort()
    reader.cancel().catch(() => {})
    return null
  }
  const cuerpo = new ReadableStream<Uint8Array>({
    start(controller) {
      if (primero.done) controller.close()
      else controller.enqueue(primero.value)
    },
    async pull(controller) {
      const { done, value } = await reader.read()
      if (done) controller.close()
      else controller.enqueue(value)
    },
    cancel() {
      reader.cancel().catch(() => {})
    },
  })
  return new Response(cuerpo, { status: res.status, headers: res.headers })
}

type GeminiPart = {
  text?: string
  thought?: boolean
  inline_data?: { mime_type: string; data: string }
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> }
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> }
  thoughtSignature?: string
  [key: string]: unknown
}

type GeminiContent = {
  role: "user" | "model"
  parts: GeminiPart[]
}

let modelosDescubiertosCache: { modelos: string[]; expira: number } | null = null

async function descubrirModeloDisponible(apiKey: string, mode: ModoAsistente, signal: AbortSignal): Promise<string | null> {
  const ahora = Date.now()
  if (!modelosDescubiertosCache || ahora > modelosDescubiertosCache.expira) {
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
        headers: { "x-goog-api-key": apiKey },
        signal,
      })
      if (!res.ok) return null
      const data = (await res.json()) as {
        models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>
      }
      const modelos = (data.models ?? [])
        .filter(m => m.name && m.supportedGenerationMethods?.includes("generateContent"))
        .map(m => m.name!.replace(/^models\//, ""))
      modelosDescubiertosCache = { modelos, expira: ahora + 10 * 60_000 }
    } catch {
      return null
    }
  }
  const lista = modelosDescubiertosCache.modelos
  if (mode === "profundo") {
    return lista.find(m => /gemini.*pro/i.test(m)) ?? lista.find(m => /gemini.*flash/i.test(m)) ?? lista[0] ?? null
  }
  if (mode === "rapido") {
    return lista.find(m => /gemini.*flash-lite/i.test(m)) ?? lista.find(m => /gemini.*flash/i.test(m)) ?? lista[0] ?? null
  }
  return lista.find(m => /gemini.*flash(?!-lite)/i.test(m)) ?? lista.find(m => /gemini.*flash/i.test(m)) ?? lista[0] ?? null
}

const payloadSchema = z.object({
  pathname: z.string().max(200).default("/"),
  /** Lo que la persona tiene abierto en pantalla ("Mes abierto: septiembre 2026"). */
  pantalla: z.array(z.string().max(160)).max(12).default([]),
  /** Sin modo, el servidor lo elige por la pregunta (elegirModo). */
  mode: z.enum(["rapido", "equilibrado", "profundo"]).optional(),
  /** Imagen opcional adjunta o pegada en la última pregunta (ya comprimida en el navegador). */
  imagen: z.object({
    data: z.string().min(1).max(2_200_000),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  }).optional(),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .min(1)
    .max(MAX_MENSAJES),
})

const PIDE_ANALISIS = /\b(por ?que|analiza|analisis|compara|comparar|comparativo|diagnostic|tendencia|recomienda|recomendacion|mas atencion|que (departamento|area) (requiere|necesita|va peor)|cual (departamento|area) (requiere|necesita|va peor))/
const ES_GUIA_SIMPLE = /^(como |donde |que es |para que sirve )/
const ES_SALUDO = /^(hola|buen(os|as)? (dias|tardes|noches)|gracias|muchas gracias|ok|va|listo|entendido|perfecto|sale)[\s!.]*$/
const ES_CORTA = /^(hola|buen(os|as)? (dias|tardes|noches)|gracias|ok|va|listo|llevame|abre|ve a|ir a|abreme)\b/

/**
 * Modo por la pregunta: profundo si pide un análisis cruzado (nunca en preguntas simples de guía);
 * rápido para saludos, gracias o "llévame a…"; equilibrado para lo demás (una consulta y su respuesta).
 */
function elegirModo(pregunta: string): ModoAsistente {
  const texto = pregunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[¿?¡!.,]/g, " ").trim()
  if (!ES_GUIA_SIMPLE.test(texto) && PIDE_ANALISIS.test(texto)) return "profundo"
  if (ES_CORTA.test(texto) || texto.split(/\s+/).length <= 2) return "rapido"
  return "equilibrado"
}

function esSaludoSimple(pregunta: string): boolean {
  const texto = pregunta.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[¿?¡!.,]/g, " ").trim()
  return ES_SALUDO.test(texto)
}

/** 2 o 3 chips de seguimiento relevantes a las herramientas recién usadas (sin turno extra de IA). */
function sugerirSeguimientos(historial: ReadonlyArray<{ name: string }>): string[] {
  if (!historial.length) return []
  const nombres = new Set(historial.map(h => h.name))
  const chips: string[] = []
  const agregar = (...items: string[]) => {
    for (const item of items) {
      if (chips.length < 3 && !chips.includes(item)) chips.push(item)
    }
  }
  if (nombres.has("resumen_mi_dia")) {
    agregar("¿Qué tarjetas Kanban tengo vencidas?", "Hallazgos vencidos de Safe Walk", "Próximos cumpleaños")
  }
  if (nombres.has("resumen_capacitacion") || nombres.has("diagnosticar_capacitacion")) {
    agregar("Compara capacitación de este mes vs el pasado", "Exportar cumplimiento de capacitación a Excel", "Redactar aviso al jefe del área con más pendientes")
  }
  if (nombres.has("consultar_curso")) {
    agregar("Armar grupos para impartir este curso", "Exportar pendientes de este curso a Excel")
  }
  if (nombres.has("buscar_empleado") || nombres.has("historial_empleado") || nombres.has("explicar_persona")) {
    agregar("¿Qué cursos le faltan a esta persona?", "Ver incidencias de esta persona")
  }
  if (nombres.has("resumen_seguridad") || nombres.has("consultar_hallazgos")) {
    agregar("Hallazgos sin evidencia de cierre", "Tendencia semanal de Safe Walk", "Descargar reporte semanal de Safe Walk")
  }
  if (nombres.has("cumplimiento_evaluaciones") || nombres.has("resumen_evaluaciones")) {
    agregar("Redactar recordatorio a evaluadores atrasados", "Exportar cumplimiento de evaluaciones a Excel")
  }
  if (nombres.has("consultar_ausentismo") || nombres.has("consultar_candidatos") || nombres.has("consultar_vacantes")) {
    agregar("Compara contrataciones de este mes vs el pasado", "Ver vacantes por cubrir")
  }
  if (nombres.has("resumen_kanban") || nombres.has("consultar_kanban")) {
    agregar("Dame el resumen de mi día", "Crear un recordatorio nuevo")
  }
  return chips
}

type MotivoSinRespuesta = "sin_tema" | "herramienta_fallo" | "sin_respuesta"

/**
 * Anota una pregunta que el asistente no pudo contestar bien (tabla asistente_sin_respuesta, solo dev
 * la lee en Ajustes › Avanzado). Si no se puede guardar, solo queda en los registros: nunca afecta la respuesta.
 */
function anotarSinRespuesta(supabase: SupabaseClient, pregunta: string, pantalla: string, motivo: MotivoSinRespuesta, detalle?: string) {
  void Promise.resolve(supabase.from("asistente_sin_respuesta").insert({
    pregunta: pregunta.slice(0, 500), pantalla: pantalla.slice(0, 200), motivo, detalle: detalle?.slice(0, 200) ?? null,
  })).then(({ error }) => { if (error) console.error("[asistente] No se pudo anotar la pregunta sin respuesta:", error.message) })
}

// Límite sencillo en memoria por usuario para evitar ráfagas accidentales.
const cuotas = new Map<string, { count: number; resetAt: number }>()

function consumirCuota(userId: string): boolean {
  const ahora = Date.now()
  const actual = cuotas.get(userId)
  if (!actual || ahora >= actual.resetAt) {
    cuotas.set(userId, { count: 1, resetAt: ahora + VENTANA_MS })
    return true
  }
  if (actual.count >= LIMITE_POR_MINUTO) return false
  actual.count += 1
  return true
}

async function autenticarUsuario(): Promise<{
  supabase: SupabaseClient
  userId: string
  role: AppRole
  displayName: string | null
  preferencias: PreferenciasAsistente
} | Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    console.error("[asistente] Faltan las variables de Supabase.")
    return Response.json({ error: AVISOS.noDisponible }, { status: 500 })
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
    return Response.json({ error: AVISOS.sesion }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name, theme_preferences")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  const role = toAppRole(profile?.role)
  if (role === "evaluador") {
    return Response.json({ error: AVISOS.sinAcceso }, { status: 403 })
  }

  const themePrefs = (profile?.theme_preferences ?? null) as { asistente?: unknown } | null
  const preferencias = normalizarPreferenciasAsistente(themePrefs?.asistente)

  return { supabase, userId: user.id, role, displayName: profile?.display_name ?? null, preferencias }
}

// 504: el modelo no empezó a responder a tiempo (esperarPrimerDato).
// 400: un modelo puede no admitir algo de la petición (herramientas, ajustes); se prueba el siguiente.
const esReintentable = (status: number) => status === 400 || status === 404 || status === 500 || status === 503 || status === 504 || status === 429

export async function POST(request: Request) {
  const auth = await autenticarUsuario()
  if (auth instanceof Response) return auth

  if (!consumirCuota(auth.userId)) {
    return Response.json(
      { error: AVISOS.muchasPreguntas },
      { status: 429 },
    )
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, "")
  if (!apiKey) {
    console.error("[asistente] Falta GEMINI_API_KEY en el servidor.")
    return Response.json(
      { error: AVISOS.noDisponible },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: AVISOS.preguntaIlegible }, { status: 400 })
  }

  const parsed = payloadSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: AVISOS.preguntaIlegible }, { status: 400 })
  }

  const ultimaPregunta = parsed.data.messages.filter(m => m.role === "user").at(-1)?.content ?? ""
  const tieneImagen = Boolean(parsed.data.imagen)
  const modoPreferido = auth.preferencias.modo !== "auto" ? auth.preferencias.modo : undefined
  const modoBase = parsed.data.mode ?? (esSaludoSimple(ultimaPregunta) && !tieneImagen ? "rapido" : modoPreferido ?? elegirModo(ultimaPregunta))
  const modo: ModoAsistente = tieneImagen && modoBase === "rapido" ? "equilibrado" : modoBase
  const envModel = process.env.GEMINI_MODEL?.trim()
  const candidatos = envModel
    ? [envModel, ...CANDIDATOS_POR_MODO[modo].filter(m => m !== envModel)]
    : [...CANDIDATOS_POR_MODO[modo]]

  const consultaReciente = parsed.data.messages
    .filter(m => m.role === "user")
    .slice(-2)
    .map(m => m.content)
    .join(" ")

  // Saludos puros no necesitan declaraciones de herramientas (ahorra tokens y responde al instante).
  const textoTema = `${consultaReciente} ${parsed.data.pantalla.join(" ")}`
  const toolDeclarations = esSaludoSimple(ultimaPregunta) && !tieneImagen
    ? []
    : herramientasParaRol(auth.role, textoTema, parsed.data.pathname)
  const systemPrompt = construirSystemPrompt({
    role: auth.role,
    pathname: parsed.data.pathname,
    displayName: auth.displayName,
    consulta: consultaReciente,
    pantalla: parsed.data.pantalla,
    herramientasActivas: new Set(toolDeclarations.map(t => t.name)),
    preferencias: auth.preferencias,
  })
  // Una pregunta de datos sin tema que la cubra (los saludos van en modo rápido y no cuentan).
  if (modo !== "rapido" && !herramientasDelTema(textoTema, parsed.data.pathname)) {
    anotarSinRespuesta(auth.supabase, ultimaPregunta, parsed.data.pathname, "sin_tema")
  }
  const anotarFalla = (detalle: string) => anotarSinRespuesta(auth.supabase, ultimaPregunta, parsed.data.pathname, "sin_respuesta", detalle)
  const baseConversation: GeminiContent[] = parsed.data.messages.map((msg, idx, arr) => {
    const esUltimoUsuario = idx === arr.length - 1 && msg.role === "user" && Boolean(parsed.data.imagen)
    const parts: GeminiPart[] = [{ text: msg.content }]
    if (esUltimoUsuario && parsed.data.imagen) {
      parts.push({
        inline_data: {
          mime_type: parsed.data.imagen.mimeType,
          data: parsed.data.imagen.data,
        },
      })
    }
    return { role: msg.role === "assistant" ? "model" : "user", parts }
  })
  const contents: GeminiContent[] = [...baseConversation]
  const historialHerramientas: Array<{ name: string; response: Record<string, unknown> }> = []

  let modeloActivo: string | null = null

  /** Convierte los resultados reales ya obtenidos en texto plano para que cualquier modelo alterno sintetice sin thoughtSignature. */
  const construirContenidosSintesis = (): GeminiContent[] => {
    const resumenDatos = historialHerramientas
      .map(item => `[${item.name}]\n${JSON.stringify(item.response)}`)
      .join("\n\n")
    return [
      ...baseConversation,
      {
        role: "user",
        parts: [
          {
            text: `Datos reales recién consultados en la base del sistema (úsalos para responder directo a la última pregunta del usuario, sin inventar cifras ni mencionar este bloque):\n\n${resumenDatos}`,
          },
        ],
      },
    ]
  }

  const esperar = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

  const abrirStream = async (
    currentContents: GeminiContent[],
    { permitirHerramientas = true }: { permitirHerramientas?: boolean } = {},
  ): Promise<Response> => {
    const lista = modeloActivo
      ? [modeloActivo, ...candidatos.filter(m => m !== modeloActivo)]
      : candidatos

    const llamar = async (modelName: string, payloadContents: GeminiContent[], conTools: boolean): Promise<Response> => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:streamGenerateContent?alt=sse`
      const espera = PRIMER_DATO_MS[modo]
      const intentar = async (conAjuste: boolean) => {
        const cancelar = new AbortController()
        const razonamiento = conAjuste ? ajusteDeRazonamiento(modelName, modo) : undefined
        // El límite cubre también la espera de los encabezados, no solo la del primer fragmento.
        const limite = setTimeout(() => cancelar.abort(), espera)
        try {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: systemPrompt }] },
              contents: payloadContents,
              ...(conTools && toolDeclarations.length > 0 ? { tools: [{ function_declarations: toolDeclarations }] } : {}),
              generationConfig: {
                temperature: 0.35,
                maxOutputTokens: modo === "profundo" ? 1536 : 1024,
                ...(razonamiento ? { thinkingConfig: razonamiento } : {}),
              },
            }),
            signal: AbortSignal.any([request.signal, cancelar.signal]),
          })
          return { res, cancelar, conAjuste: Boolean(razonamiento) }
        } catch (cause) {
          if (request.signal.aborted || !cancelar.signal.aborted) throw cause
          console.warn(`[asistente] ${modelName} no contestó en ${espera} ms; se intenta el siguiente.`)
          return { res: new Response(null, { status: 504 }), cancelar, conAjuste: Boolean(razonamiento) }
        } finally {
          clearTimeout(limite)
        }
      }

      /** Registra el rechazo de un modelo con lo necesario para diagnosticarlo (nunca llega a la persona). */
      const registrarRechazo = async (res: Response, conAjuste: boolean) => {
        if (res.ok || res.status === 504) return
        const motivo = await res.clone().text().catch(() => "")
        console.error(
          `[asistente] ${modelName} HTTP ${res.status} (ronda ${historialHerramientas.length ? "con datos" : "inicial"}, ajuste de razonamiento: ${conAjuste ? "sí" : "no"}): ${motivo.slice(0, 300)}`,
        )
      }

      let intento = await intentar(true)
      await registrarRechazo(intento.res, intento.conAjuste)
      // Un modelo que no admite el ajuste de razonamiento responde 400 (a veces con un mensaje
      // genérico, "invalid argument"): se recuerda y se repite sin él.
      if (intento.res.status === 400 && intento.conAjuste) {
        modelosSinAjusteDeRazonamiento.add(modelName)
        intento = await intentar(false)
        await registrarRechazo(intento.res, false)
      }
      if (!intento.res.ok || !intento.res.body) return intento.res
      const inicio = Date.now()
      const vigilada = await esperarPrimerDato(intento.res, intento.cancelar, espera)
      // Tiempos en los registros de Vercel para ubicar las esperas largas.
      if (vigilada) console.info(`[asistente] ${modelName} empezó a responder en ${Date.now() - inicio} ms`)
      if (!vigilada) console.warn(`[asistente] ${modelName} no empezó a responder en ${espera} ms; se intenta el siguiente.`)
      return vigilada ?? new Response(null, { status: 504 })
    }

    const tieneToolHistory = historialHerramientas.length > 0
    let res: Response | null = null

    for (const modelName of lista) {
      const mismoModelo = modeloActivo === null || modelName === modeloActivo
      const usarSintesis = !permitirHerramientas || (tieneToolHistory && !mismoModelo)
      const bodyContents = usarSintesis ? construirContenidosSintesis() : currentContents
      const conTools = !usarSintesis && permitirHerramientas

      res = await llamar(modelName, bodyContents, conTools)

      // Si el mismo modelo rechazó el turno con herramientas (400) o falló transitoriamente (503), reintenta con síntesis plana.
      if (tieneToolHistory && !usarSintesis && (res.status === 400 || res.status === 503)) {
        if (res.status === 503) await esperar(450)
        res = await llamar(modelName, construirContenidosSintesis(), false)
      }

      if (!esReintentable(res.status)) {
        if (res.ok) modeloActivo = modelName
        return res
      }
    }

    const descubierto = await descubrirModeloDisponible(apiKey, modo, request.signal)
    if (descubierto && !lista.includes(descubierto)) {
      const usarSintesis = !permitirHerramientas || tieneToolHistory
      res = await llamar(descubierto, usarSintesis ? construirContenidosSintesis() : currentContents, !usarSintesis)
      if (res.ok) modeloActivo = descubierto
    }
    return res ?? new Response(null, { status: 502 })
  }

  const decoder = new TextDecoder()
  const encoder = new TextEncoder()

  const leerTurnoSSE = async (
    upstream: Response,
    onText: (chunk: string) => void,
    onConsulta: (call: { name: string; args?: Record<string, unknown> }) => void,
  ): Promise<{ modelParts: GeminiPart[]; functionCalls: Array<{ id?: string; name: string; args?: Record<string, unknown> }> }> => {
    const reader = upstream.body!.getReader()
    const modelParts: GeminiPart[] = []
    const functionCalls: Array<{ id?: string; name: string; args?: Record<string, unknown> }> = []
    let buffer = ""

    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          buffer += decoder.decode()
        } else {
          buffer += decoder.decode(value, { stream: true })
        }
        const lines = buffer.split("\n")
        if (!done) {
          buffer = lines.pop() ?? ""
        } else {
          buffer = ""
        }

        for (const rawLine of lines) {
          const line = rawLine.trim()
          if (!line.startsWith("data:")) continue
          const jsonText = line.slice(5).trim()
          if (!jsonText || jsonText === "[DONE]") continue
          try {
            const event = JSON.parse(jsonText) as {
              candidates?: Array<{ content?: { parts?: GeminiPart[] } }>
            }
            const parts = event.candidates?.[0]?.content?.parts ?? []
            for (const part of parts) {
              if (part.functionCall) {
                modelParts.push(part)
                functionCalls.push(part.functionCall)
                onConsulta(part.functionCall)
              } else if (!part.thought && part.text) {
                onText(part.text)
              }
            }
          } catch {
            // Ignora fragmentos parciales SSE.
          }
        }
        if (done) break
      }
    } finally {
      reader.releaseLock()
    }

    return { modelParts, functionCalls }
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const widgets: WidgetsAsistente = {}
      try {
        // Abre el flujo de inmediato para mostrar estado vivo desde el milisegundo 0.
        if (toolDeclarations.length > 0) {
          controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ label: modo === "profundo" ? "Analizando tu pregunta" : "Pensando" })}\u001f`))
        }

        let currentUpstream: Response
        try {
          currentUpstream = await abrirStream(contents)
        } catch (cause) {
          if (request.signal.aborted) return
          console.error("[asistente] Error de conexión con Gemini:", cause)
          anotarFalla("Sin conexión con el modelo")
          controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ error: AVISOS.sinRespuesta, status: 502 })}\u001f`))
          return
        }

        if (!currentUpstream.ok || !currentUpstream.body) {
          let motivo = ""
          try {
            const errText = await currentUpstream.text()
            const errJson = JSON.parse(errText) as { error?: { message?: string } }
            motivo = errJson.error?.message?.trim() || errText.slice(0, 180)
          } catch {
            // Sin cuerpo legible.
          }
          console.error(`[asistente] Gemini HTTP ${currentUpstream.status}:`, motivo)
          anotarFalla(`Modelo respondió ${currentUpstream.status}`)
          const status = currentUpstream.status === 429 ? 429 : 502
          const detail = currentUpstream.status === 429
            ? AVISOS.saturado
            : currentUpstream.status === 504
              ? AVISOS.lento
              : AVISOS.sinRespuesta
          controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ error: detail, status })}\u001f`))
          return
        }

        for (let ronda = 0; ronda <= MAX_RONDAS_HERRAMIENTAS; ronda++) {
          // Cada consulta se anuncia en cuanto el modelo la pide, no al terminar su turno.
          const pasosEmitidos = new Set<string>()
          const { modelParts, functionCalls } = await leerTurnoSSE(
            currentUpstream,
            text => controller.enqueue(encoder.encode(text)),
            call => {
              if (ronda === MAX_RONDAS_HERRAMIENTAS) return
              const label = etiquetaHerramienta(call.name, call.args ?? {})
              if (pasosEmitidos.has(label)) return
              pasosEmitidos.add(label)
              controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ label })}\u001f`))
            },
          )

          if (functionCalls.length === 0 || ronda === MAX_RONDAS_HERRAMIENTAS) break

          const resultados = await Promise.all(
            functionCalls.map(async call => {
              const inicio = Date.now()
              const response = await ejecutarHerramienta(call.name, call.args ?? {}, {
                supabase: auth.supabase,
                userId: auth.userId,
                role: auth.role,
                widgets,
              })
              console.info(`[asistente] ${call.name} respondió en ${Date.now() - inicio} ms`)
              return { id: call.id, name: call.name, response }
            }),
          )

          for (const res of resultados) {
            historialHerramientas.push({ name: res.name, response: res.response })
            if ("error" in res.response) {
              anotarSinRespuesta(auth.supabase, ultimaPregunta, parsed.data.pathname, "herramienta_fallo", `${res.name}: ${String(res.response.error)}`)
            }
          }

          contents.push({ role: "model", parts: modelParts })
          contents.push({
            role: "user",
            parts: resultados.map(res => ({
              functionResponse: {
                ...(res.id ? { id: res.id } : {}),
                name: res.name,
                response: res.response,
              },
            })),
          })

          controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ label: "Preparando respuesta" })}\u001f`))
          currentUpstream = await abrirStream(contents, {
            permitirHerramientas: ronda + 1 < MAX_RONDAS_HERRAMIENTAS,
          })
          if (!currentUpstream.ok || !currentUpstream.body) {
            const errBody = await currentUpstream.text().catch(() => "")
            console.error(`[asistente] Gemini ronda ${ronda + 1} HTTP ${currentUpstream.status}:`, errBody.slice(0, 300))
            anotarFalla(`Ronda ${ronda + 1}: modelo respondió ${currentUpstream.status}`)
            controller.enqueue(encoder.encode(`\n\n${AVISOS.incompleta}`))
            break
          }
        }

        // Chips de seguimiento solo cuando no hay una tarjeta de Confirmar pendiente de atención.
        const tieneConfirmacion = Boolean(
          widgets.confirmaciones?.length ||
          widgets.recordatorios?.length ||
          widgets.movimientosKanban?.length ||
          widgets.cursosEmpleado?.length ||
          widgets.lockers?.length ||
          widgets.candidatos?.length ||
          widgets.ausencias?.length ||
          widgets.etapas?.length ||
          widgets.seguimientosIngreso?.length ||
          widgets.formatosRecontratacion?.length,
        )
        if (!tieneConfirmacion && !widgets.autoNavigate) {
          const chips = sugerirSeguimientos(historialHerramientas)
          if (chips.length) widgets.seguimientos = chips
        }

        const tieneWidgets =
          Boolean(widgets.autoNavigate) ||
          Boolean(widgets.chart) ||
          Boolean(widgets.actions?.length) ||
          Boolean(widgets.exports?.length) ||
          Boolean(widgets.seguimientos?.length) ||
          Boolean(widgets.confirmaciones?.length) ||
          Boolean(widgets.recordatorios?.length) ||
          Boolean(widgets.movimientosKanban?.length) ||
          Boolean(widgets.cursosEmpleado?.length) ||
          Boolean(widgets.lockers?.length) ||
          Boolean(widgets.candidatos?.length) ||
          Boolean(widgets.ausencias?.length) ||
          Boolean(widgets.etapas?.length) ||
          Boolean(widgets.seguimientosIngreso?.length) ||
          Boolean(widgets.formatosRecontratacion?.length)

        if (tieneWidgets) {
          controller.enqueue(encoder.encode(`\u001e${JSON.stringify(widgets)}`))
        }
      } catch (cause) {
        if (!request.signal.aborted) {
          console.error("[asistente] Error durante streaming con herramientas:", cause)
        }
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}
