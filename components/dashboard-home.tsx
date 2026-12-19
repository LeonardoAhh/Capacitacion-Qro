"use client"

import { CumplimientoProvider } from "@/components/dashboard-cumplimiento-context"
import DashboardCumplimiento from "@/components/dashboard-cumplimiento"
import DashboardYearlyCompliance from "@/components/dashboard-yearly-compliance"
import RgCumplimientoChart from "@/components/rg-cumplimiento-chart"
import CapacitacionChart from "@/components/capacitacion-chart"
import TrainingHoursKPI from "@/components/training-hours-kpi"
import RegistrosSemanaChart from "@/components/registros-semana-chart"
import { SafetyIndicatorsPage } from "@/components/content/safety-indicators-page"
import { OMISIONES_MARCAJE_CONFIG, RETARDOS_CONFIG } from "@/lib/plantilla/registros-por-dia"

/**
 * Inicio: todos los indicadores en una sola página. Por tamaño de pantalla: 1 columna en teléfono y
 * tablet, 2 desde 80rem (PC, xl).
 */
export default function DashboardHome() {
    return (
        <CumplimientoProvider>
            <div className="grid grid-cols-1 gap-4 dense:gap-3 xl:grid-cols-2">
                    <div className="xl:col-span-2"><RegistrosSemanaChart config={OMISIONES_MARCAJE_CONFIG} label="Indicador Omisiones" compararPersonal /></div>
                    <div className="xl:col-span-2"><RegistrosSemanaChart config={RETARDOS_CONFIG} label="Indicador Retardos" /></div>
                    {/* Serie larga (varios años): ocupa las dos columnas. */}
                    <div className="xl:col-span-2"><TrainingHoursKPI /></div>
                    <CapacitacionChart />
                    <DashboardCumplimiento />
                    <RgCumplimientoChart />
                    <DashboardYearlyCompliance />
                    <SafetyIndicatorsPage />
            </div>
        </CumplimientoProvider>
    )
}
