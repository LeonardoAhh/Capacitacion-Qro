"use client"

import { useState } from "react"
import { Eye, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { MaintenanceScreen } from "@/components/maintenance-screen"
import { OutageScreen } from "@/components/outage-screen"
import type { MaintenanceVariant } from "@/lib/hooks/useMaintenanceMode"

/**
 * Vista previa de la pantalla de mantenimiento a pantalla completa, con una cuenta regresiva
 * del tiempo elegido. No activa nada: en local el guardia nunca la muestra, así se revisa.
 * Diálogo a pantalla completa que se apila sobre el de Configuración (foco atrapado, Esc cierra).
 */
export function MaintenancePreview({ seconds, variant = "maintenance" }: { seconds: number | null; variant?: MaintenanceVariant }) {
  const [endsAt, setEndsAt] = useState<string | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {/* La hora de fin se fija al abrir: la cuenta corre desde ese momento. */}
        <Button type="button" variant="outline" size="sm"
          onClick={() => setEndsAt(seconds ? new Date(Date.now() + seconds * 1000).toISOString() : null)}>
          <Eye aria-hidden="true" />Ver
        </Button>
      </DialogTrigger>
      <DialogContent raw placement="full" className="z-(--z-mantenimiento)" aria-describedby={undefined}>
        <DialogTitle className="sr-only">
          {variant === "outage" ? "Vista previa de servicio no disponible" : "Vista previa de la pantalla de mantenimiento"}
        </DialogTitle>
        {variant === "outage" ? <OutageScreen preview /> : <MaintenanceScreen endsAt={endsAt} />}
        <DialogClose asChild>
          <Button type="button" variant="outline" size="sm" className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-10 md:right-8 md:top-8">
            <X aria-hidden="true" />Cerrar vista previa
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
