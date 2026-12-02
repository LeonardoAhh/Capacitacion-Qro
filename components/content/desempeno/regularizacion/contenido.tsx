"use client"

import { nombrePropio } from "@/lib/texto/nombre-propio"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { DesempenoForm } from "@/components/content/desempeno-form-operativo"
import { Skeleton } from "@/components/ui/skeleton"
import { PendientesLista } from "./pendientes-lista"
import { useRegularizacion } from "./use-regularizacion"
import { useRole } from "@/lib/hooks/useRole"
import { useUser } from "@/lib/hooks/useUser"

export function RegularizacionContenido() {
  const { supervisesEvaluations, loading: roleLoading } = useRole()
  const { user, loading: userLoading } = useUser()
  const allowed = !roleLoading && !userLoading && Boolean(user) && supervisesEvaluations
  const flow = useRegularizacion(allowed)

  if (roleLoading || userLoading) {
    return <div className="space-y-2" role="status" aria-label="Cargando acceso">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
    </div>
  }
  if (!allowed) return <Alert variant="destructive"><AlertTitle>Acceso restringido</AlertTitle><AlertDescription>Esta captura está disponible para administración y desarrollo.</AlertDescription></Alert>

  return <div className="space-y-4">
    {flow.error && <Alert variant="destructive" role="alert"><AlertTitle>No se pudo completar la operación</AlertTitle><AlertDescription>{flow.error}</AlertDescription></Alert>}
    {flow.success && <Alert role="status"><AlertTitle>Captura guardada</AlertTitle><AlertDescription>{flow.success}</AlertDescription></Alert>}

    {flow.selected ? <section aria-label={`Captura tardía de ${nombrePropio(flow.selected.nombre)}`} className="space-y-6 dense:space-y-4">
      {flow.loadingDraft ? <Skeleton className="h-48 w-full rounded-xl" role="status" aria-label="Preparando evaluación" /> : flow.data && <DesempenoForm
        data={flow.data}
        onUpdate={flow.setData}
        onGuardar={flow.guardar}
        guardarDisabled={flow.saving || !flow.motivo.trim()}
        guardarTooltip={flow.motivo.trim() ? undefined : "Explica el motivo de la captura tardía para guardar."}
        saving={flow.saving}
        onExit={flow.cerrar}
        lateCapture={{
          motivo: flow.motivo,
          onMotivoChange: flow.setMotivo,
        }}
      />}
    </section> : flow.loading ? <div className="space-y-2" role="status" aria-label="Cargando evaluaciones vencidas">
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-(--control-height) w-full" />)}
    </div>
      : !flow.error && <PendientesLista items={flow.pendientes} onSelect={flow.abrir} />}
  </div>
}
