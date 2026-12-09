/**
 * Copia los reportes diarios de la base de rys a la de cp (tabla reportes_diarios).
 * Corre primero supabase/migrations/202612091200_reportes_diarios.sql en cp.
 *
 * Uso:
 *   node scripts/migrar-rys/reportes-diarios.mjs --dry-run
 *   node scripts/migrar-rys/reportes-diarios.mjs
 *
 * Lee las URLs de cp/.env.local y rys/.env, y la llave de servicio de cp de .env.local.
 * Solo falta la llave de servicio de rys (rys/.env solo tiene la pública):
 *   $env:RYS_SUPABASE_SERVICE_ROLE_KEY = "..."
 * Cualquier variable ya definida en la terminal tiene prioridad.
 */
import { existsSync, readFileSync } from "node:fs"
import { parseEnv } from "node:util"
import { createClient } from "@supabase/supabase-js"

const leerEnv = (ruta) => (existsSync(ruta) ? parseEnv(readFileSync(ruta, "utf8")) : {})
const cp = leerEnv(new URL("../../.env.local", import.meta.url))
const rys = leerEnv(new URL("../../../rys/.env", import.meta.url))

const valores = {
  RYS_SUPABASE_URL: process.env.RYS_SUPABASE_URL ?? rys.SUPABASE_URL ?? rys.VITE_SUPABASE_URL,
  RYS_SUPABASE_SERVICE_ROLE_KEY: process.env.RYS_SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_URL: process.env.SUPABASE_URL ?? cp.NEXT_PUBLIC_SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? cp.SUPABASE_SERVICE_ROLE_KEY,
}

const env = (name) => {
  const value = valores[name]
  if (!value) throw new Error(`Falta ${name}. Defínela en la terminal antes de correr el script.`)
  return value
}

if (valores.RYS_SUPABASE_URL === valores.SUPABASE_URL) throw new Error("Origen y destino son la misma base; revisa las URLs.")

const DRY_RUN = process.argv.includes("--dry-run")
const COLUMNS = "mes, data, total_empleados, total_incidencias, tasa_asistencia, dias_disponibles, total_ausentismo, pct_ausentismo, created_at, updated_at"

const origen = createClient(env("RYS_SUPABASE_URL"), env("RYS_SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } })
const destino = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } })

const { data: reportes, error } = await origen.from("reportes_diarios").select(COLUMNS).order("mes")
if (error) throw new Error(`No se pudieron leer los reportes de rys: ${error.message}`)

console.log(`${reportes.length} reportes en rys: ${reportes.map((r) => r.mes).join(", ") || "ninguno"}`)
if (DRY_RUN || reportes.length === 0) process.exit(0)

// uploaded_by no se copia: los usuarios de rys no existen en la base de cp.
const filas = reportes.map((r) => ({ ...r, uploaded_by: null }))
for (const fila of filas) {
  const { error: errorDestino } = await destino.from("reportes_diarios").upsert(fila, { onConflict: "mes" })
  if (errorDestino) throw new Error(`Falló ${fila.mes}: ${errorDestino.message}`)
  console.log(`Copiado ${fila.mes}`)
}
console.log("Listo.")
