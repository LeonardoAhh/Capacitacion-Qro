"use client"

import { useEffect, useState } from "react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Pista } from "@/components/ui/tooltip"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"
import { supabase } from "@/lib/supabase/client"
import { CONECTADO_MS } from "@/lib/version-app"

interface Conectado { user_id: string; nombre: string; avatar_url: string | null }

const VISIBLES = 8
const RELEER_MS = 60_000
const AVATAR = "flex size-6 shrink-0 items-center justify-center rounded-full bg-muted-foreground text-eyebrow text-background ring-2 ring-sidebar"

/** "Carlos Ramírez" → "CR". */
const iniciales = (nombre: string) =>
  nombre.trim().split(/\s+/).slice(0, 2).map(palabra => palabra.charAt(0)).join("").toLocaleUpperCase("es-MX")

/**
 * Quién más está usando el sistema ahora (avisó en los últimos 5 minutos, como Ajustes › Usuarios),
 * solo para dev: es quien ya puede leer la actividad de todas las cuentas. Sin nadie más, no se pinta.
 */
export function SidebarConectados() {
  const { role } = useRole()
  const userId = useUser().user?.id
  const [conectados, setConectados] = useState<Conectado[]>([])
  const esDev = role === "dev"

  useEffect(() => {
    if (!esDev) return
    let vigente = true
    const leer = async () => {
      const { data, error } = await supabase.from("profiles")
        .select("user_id, display_name, first_name, last_name, email, avatar_url")
        .gte("visto_en", new Date(Date.now() - CONECTADO_MS).toISOString())
      // Si falla, se queda la lista anterior; la siguiente lectura lo vuelve a intentar.
      if (!vigente || error) return
      setConectados((data ?? []).map(p => ({
        user_id: p.user_id,
        nombre: p.display_name?.trim() || [p.first_name, p.last_name].filter(Boolean).join(" ").trim() || p.email,
        avatar_url: p.avatar_url?.trim() || null,
      })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")))
    }
    void leer()
    const intervalo = window.setInterval(() => void leer(), RELEER_MS)
    return () => { vigente = false; window.clearInterval(intervalo) }
  }, [esDev])

  const otros = conectados.filter(c => c.user_id !== userId)
  if (!esDev || !otros.length) return null
  const ocultos = otros.slice(VISIBLES)

  return (
    <div className="flex shrink-0 items-center gap-2 px-5 pb-2">
      <h2 className="text-eyebrow uppercase text-muted-foreground">
        Conectados <span className="tabular-nums">· {otros.length}</span>
      </h2>
      <ul className="flex items-center -space-x-1.5">
        {otros.slice(0, VISIBLES).map(c => (
          <li key={c.user_id}>
            <Pista texto={c.nombre}><Avatar className="size-6 ring-2 ring-sidebar">
              {c.avatar_url && <AvatarImage src={c.avatar_url} alt="" className="object-cover" />}
              <AvatarFallback aria-hidden="true" className={AVATAR}>{iniciales(c.nombre)}</AvatarFallback>
              <span className="sr-only">{c.nombre}</span>
            </Avatar></Pista>
          </li>
        ))}
        {ocultos.length > 0 && (
          <li>
            <Pista texto={ocultos.map(c => c.nombre).join(", ")}><span className={AVATAR}>
              <span aria-hidden="true">+{ocultos.length}</span>
              <span className="sr-only">También conectados: {ocultos.map(c => c.nombre).join(", ")}</span>
            </span></Pista>
          </li>
        )}
      </ul>
    </div>
  )
}
