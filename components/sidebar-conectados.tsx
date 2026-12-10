"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { useAppReducedMotion } from "@/components/app-transition"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Pista } from "@/components/ui/tooltip"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"
import { supabase } from "@/lib/supabase/client"
import { CONECTADO_MS } from "@/lib/version-app"
import { SPRINGS } from "@/lib/motion"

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
  const reducido = useAppReducedMotion()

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
    // Con la pestaña oculta no lee: nadie ve la lista.
    const intervalo = window.setInterval(() => { if (!document.hidden) void leer() }, RELEER_MS)
    return () => { vigente = false; window.clearInterval(intervalo) }
  }, [esDev])

  const otros = conectados.filter(c => c.user_id !== userId)
  if (!esDev || !otros.length) return null
  const ocultos = otros.slice(VISIBLES)

  // Solo entran o salen quienes se conectan o desconectan con la barra a la vista; la primera
  // carga aparece sin animar.
  const animar = {
    layout: "position" as const,
    initial: { opacity: 0, scale: 0.6 },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: 0.6 },
    transition: reducido ? { duration: 0 } : SPRINGS.chip,
  }

  return (
    // Avatares primero y la fila al revés: si la etiqueta no cabe junto a ellos, baja a una segunda
    // línea que el alto fijo oculta, y los avatares siempre se ven.
    <div className="mb-2 flex h-7 shrink-0 flex-row-reverse flex-wrap items-center justify-end gap-x-2 overflow-hidden px-5">
      <ul className="flex items-center -space-x-1.5">
        <AnimatePresence initial={false}>
        {otros.slice(0, VISIBLES).map(c => (
          <motion.li key={c.user_id} {...animar}>
            <Pista texto={c.nombre}><Avatar className="size-6 ring-2 ring-sidebar">
              {c.avatar_url && <AvatarImage src={c.avatar_url} alt="" className="object-cover" />}
              <AvatarFallback aria-hidden="true" className={AVATAR}>{iniciales(c.nombre)}</AvatarFallback>
              <span className="sr-only">{c.nombre}</span>
            </Avatar></Pista>
          </motion.li>
        ))}
        {ocultos.length > 0 && (
          <motion.li key="mas" {...animar}>
            <Pista texto={ocultos.map(c => c.nombre).join(", ")}><span className={AVATAR}>
              <span aria-hidden="true">+{ocultos.length}</span>
              <span className="sr-only">También conectados: {ocultos.map(c => c.nombre).join(", ")}</span>
            </span></Pista>
          </motion.li>
        )}
        </AnimatePresence>
      </ul>
      <h2 className="whitespace-nowrap text-eyebrow uppercase text-muted-foreground">
        Conectados <span className="tabular-nums">· {otros.length}</span>
      </h2>
    </div>
  )
}
