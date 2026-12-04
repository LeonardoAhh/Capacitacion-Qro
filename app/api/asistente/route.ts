import { createServerClient } from "@supabase/ssr"
import type { SupabaseClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { z } from "zod"
import { toAppRole, type AppRole } from "@/lib/constants/roles"
import { construirSystemPrompt, type ModoAsistente, type WidgetsAsistente } from "@/lib/asistente/conocimiento"
import { ejecutarHerramienta, etiquetaHerramienta, herramientasParaRol } from "@/lib/asistente/herramientas"

export const runtime = "nodejs"

const CANDIDATOS_POR_MODO: Record<ModoAsistente, readonly string[]> = {
  rapido: ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"],
  equilibrado: ["gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest", "gemini-2.5-flash-lite"],
  profundo: ["gemini-pro-latest", "gemini-2.5-pro", "gemini-flash-latest", "gemini-2.5-flash"],
}
const LIMITE_POR_MINUTO = 20
const VENTANA_MS = 60_000
const MAX_MENSAJES = 16
const MAX_RONDAS_HERRAMIENTAS = 5

type GeminiPart = {
  text?: string
  thought?: boolean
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
  mode: z.enum(["rapido", "equilibrado", "profundo"]).default("equilibrado"),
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
} | Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) {
    return Response.json({ error: "Configuración de sesión incompleta." }, { status: 500 })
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
    return Response.json({ error: "Inicia sesión para usar el asistente." }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, display_name")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  const role = toAppRole(profile?.role)
  if (role === "evaluador") {
    return Response.json({ error: "El asistente no está disponible para este rol." }, { status: 403 })
  }

  return { supabase, userId: user.id, role, displayName: profile?.display_name ?? null }
}

const esReintentable = (status: number) => status === 404 || status === 503 || status === 429

export async function POST(request: Request) {
  const auth = await autenticarUsuario()
  if (auth instanceof Response) return auth

  if (!consumirCuota(auth.userId)) {
    return Response.json(
      { error: "Límite temporal alcanzado. Espera un minuto antes de enviar otra consulta." },
      { status: 429 },
    )
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim().replace(/^["']|["']$/g, "")
  if (!apiKey) {
    return Response.json(
      { error: "Falta configurar GEMINI_API_KEY en el servidor para activar las respuestas con IA." },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "Solicitud inválida." }, { status: 400 })
  }

  const parsed = payloadSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json({ error: "Escribe un mensaje válido para consultar." }, { status: 400 })
  }

  const envModel = process.env.GEMINI_MODEL?.trim()
  const candidatos = envModel
    ? [envModel, ...CANDIDATOS_POR_MODO[parsed.data.mode].filter(m => m !== envModel)]
    : [...CANDIDATOS_POR_MODO[parsed.data.mode]]

  const consultaReciente = parsed.data.messages
    .filter(m => m.role === "user")
    .slice(-2)
    .map(m => m.content)
    .join(" ")

  const systemPrompt = construirSystemPrompt({
    role: auth.role,
    pathname: parsed.data.pathname,
    displayName: auth.displayName,
    consulta: consultaReciente,
  })
  const toolDeclarations = herramientasParaRol(auth.role)
  const baseConversation: GeminiContent[] = parsed.data.messages.map(msg => ({
    role: msg.role === "assistant" ? "model" : "user",
    parts: [{ text: msg.content }],
  }))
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

    const llamar = (modelName: string, payloadContents: GeminiContent[], conTools: boolean) => {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:streamGenerateContent?alt=sse`
      return fetch(endpoint, {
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
            maxOutputTokens: parsed.data.mode === "profundo" ? 1536 : 1024,
          },
        }),
        signal: request.signal,
      })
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

    const descubierto = await descubrirModeloDisponible(apiKey, parsed.data.mode, request.signal)
    if (descubierto && !lista.includes(descubierto)) {
      const usarSintesis = !permitirHerramientas || tieneToolHistory
      res = await llamar(descubierto, usarSintesis ? construirContenidosSintesis() : currentContents, !usarSintesis)
      if (res.ok) modeloActivo = descubierto
    }
    return res ?? new Response(null, { status: 502 })
  }

  // Primer turno: verifica errores HTTP antes de abrir la respuesta en streaming al navegador.
  let firstUpstream: Response
  try {
    firstUpstream = await abrirStream(contents)
  } catch (cause) {
    if (request.signal.aborted) return new Response(null, { status: 499 })
    console.error("[asistente] Error de conexión con Gemini:", cause)
    return Response.json({ error: "No se pudo conectar con el servicio de IA." }, { status: 502 })
  }

  if (!firstUpstream.ok || !firstUpstream.body) {
    let motivo = ""
    try {
      const errText = await firstUpstream.text()
      const errJson = JSON.parse(errText) as { error?: { message?: string } }
      motivo = errJson.error?.message?.trim() || errText.slice(0, 180)
    } catch {
      // Sin cuerpo legible.
    }
    console.error(`[asistente] Gemini HTTP ${firstUpstream.status}:`, motivo)
    const status = firstUpstream.status === 429 ? 429 : 502
    const detail = firstUpstream.status === 429
      ? "Se alcanzó el límite de consultas de Gemini. Intenta de nuevo en un momento."
      : motivo
        ? `Gemini rechazó la solicitud (${firstUpstream.status}): ${motivo}`
        : `Gemini respondió con error (${firstUpstream.status}). Intenta de nuevo.`
    return Response.json({ error: detail }, { status })
  }

  const decoder = new TextDecoder()
  const encoder = new TextEncoder()

  const leerTurnoSSE = async (
    upstream: Response,
    onText: (chunk: string) => void,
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
        let currentUpstream: Response = firstUpstream
        for (let ronda = 0; ronda <= MAX_RONDAS_HERRAMIENTAS; ronda++) {
          const { modelParts, functionCalls } = await leerTurnoSSE(currentUpstream, text => {
            controller.enqueue(encoder.encode(text))
          })

          if (functionCalls.length === 0 || ronda === MAX_RONDAS_HERRAMIENTAS) break

          const pasosEmitidos = new Set<string>()
          for (const call of functionCalls) {
            const label = etiquetaHerramienta(call.name, call.args ?? {})
            if (pasosEmitidos.has(label)) continue
            pasosEmitidos.add(label)
            controller.enqueue(encoder.encode(`\u001f${JSON.stringify({ label })}\u001f`))
          }

          const resultados = await Promise.all(
            functionCalls.map(async call => ({
              id: call.id,
              name: call.name,
              response: await ejecutarHerramienta(call.name, call.args ?? {}, {
                supabase: auth.supabase,
                userId: auth.userId,
                role: auth.role,
                widgets,
              }),
            })),
          )

          for (const res of resultados) {
            historialHerramientas.push({ name: res.name, response: res.response })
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
            controller.enqueue(encoder.encode("\n\nNo se pudo completar la consulta en este momento. Intenta de nuevo."))
            break
          }
        }

        const tieneWidgets =
          Boolean(widgets.autoNavigate) ||
          Boolean(widgets.chart) ||
          Boolean(widgets.actions?.length) ||
          Boolean(widgets.exports?.length)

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
