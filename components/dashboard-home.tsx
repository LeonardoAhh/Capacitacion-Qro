"use client"

import { useState } from "react"
import { BadgeCheck, Clock, Fingerprint, GraduationCap, ShieldCheck, Timer, TrendingUp } from "lucide-react"
import { GreetingBar } from "@/components/greeting-bar"
import { SectionNavLayout, type SectionNavItem } from "@/components/ui/section-nav-layout"
import { CumplimientoProvider } from "@/components/dashboard-cumplimiento-context"
import DashboardCumplimiento from "@/components/dashboard-cumplimiento"
import DashboardYearlyCompliance from "@/components/dashboard-yearly-compliance"
import RgCumplimientoChart from "@/components/rg-cumplimiento-chart"
import CapacitacionChart from "@/components/capacitacion-chart"
import TrainingHoursKPI from "@/components/training-hours-kpi"
import RegistrosSemanaChart from "@/components/registros-semana-chart"
import { OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG } from "@/lib/plantilla/registros-por-dia"

const RetardosChart = () => <RegistrosSemanaChart config={RETARDOS_CONFIG} label="Retardos" />
const OmisionesMarcajeChart = () => <RegistrosSemanaChart config={OMISIONES_MARCAJE_CONFIG} label="Omisión de marcajes" />

/** Apartados de Inicio: uno a la vez, elegidos en la barra lateral interna. */
const SECCIONES = [
    { id: "horas", label: "Horas de capacitación", icon: Clock, Panel: TrainingHoursKPI },
    { id: "cursos", label: "Cursos impartidos", icon: GraduationCap, Panel: CapacitacionChart },
    { id: "cumplimiento", label: "Cumplimiento general", icon: BadgeCheck, Panel: DashboardCumplimiento },
    { id: "rg", label: "RG-REC-048", icon: ShieldCheck, Panel: RgCumplimientoChart },
    { id: "ingreso", label: "Por año de ingreso", icon: TrendingUp, Panel: DashboardYearlyCompliance },
    { id: "retardos", label: "Retardos", icon: Timer, Panel: RetardosChart },
    { id: "omisiones", label: "Omisión de marcajes", icon: Fingerprint, Panel: OmisionesMarcajeChart },
] as const

type SeccionId = (typeof SECCIONES)[number]["id"]

const NAV: readonly SectionNavItem<SeccionId>[] = SECCIONES.map(({ id, label, icon }) => ({ id, label, icon }))

function DashboardContent() {
    const [activa, setActiva] = useState<SeccionId>(SECCIONES[0].id)
    const seccion = SECCIONES.find(item => item.id === activa) ?? SECCIONES[0]
    const { Panel } = seccion

    return (
        <div className="space-y-6 dense:space-y-4">
            <GreetingBar />

            {/* Navegación interna compartida: la fila activa se desliza y cada apartado entra con un fundido corto. */}
            <SectionNavLayout label="Apartados de inicio" items={NAV} value={activa} onValueChange={setActiva}>
                <Panel />
            </SectionNavLayout>
        </div>
    )
}

export default function DashboardHome() {
    return (
        <CumplimientoProvider>
            <DashboardContent />
        </CumplimientoProvider>
    )
}
