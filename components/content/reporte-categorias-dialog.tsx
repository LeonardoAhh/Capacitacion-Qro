"use client"

import { useState } from "react"
import { FileSpreadsheet, FileText } from "lucide-react"
import { InlineError } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { ModalBody, ModalHeader, ResponsiveShell } from "@/components/ui/responsive-shell"
import { Spinner } from "@/components/ui/spinner"
import { usePromociones } from "@/lib/hooks/usePromociones"
import { exportPromocionesExcel, exportPromocionesPDF } from "@/lib/promociones/export"
import { ordenarPorCategoria } from "@/lib/promociones/utils"
import { notify } from "@/lib/notify"

type Formato = "pdf" | "excel"

/** Contenido montado solo con el modal abierto: Categorías se lee al pedir el reporte. */
function ReporteCategorias() {
  const { empleados, loading, error } = usePromociones()
  const [generando, setGenerando] = useState<Formato | null>(null)
  const lista = ordenarPorCategoria(empleados)

  const descargar = async (formato: Formato) => {
    if (lista.length === 0) { notify.error("No hay registros para descargar"); return }
    setGenerando(formato)
    const meta = { filtros: { busqueda: "", estado: "todos" } }
    try {
      if (formato === "pdf") await exportPromocionesPDF(lista, meta)
      else await exportPromocionesExcel(lista, meta)
      notify.success(`${formato === "pdf" ? "PDF" : "Excel"} generado (${lista.length} registros)`)
    } catch (cause) {
      console.error(cause)
      notify.error(`No se pudo descargar el ${formato === "pdf" ? "PDF" : "Excel"}`)
    } finally {
      setGenerando(null)
    }
  }

  return (
    <ModalBody className="space-y-4">
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-body-md text-muted-foreground"><Spinner />Cargando categorías…</p>
      ) : error ? (
        <InlineError>{error}</InlineError>
      ) : (
        <p className="text-body-md text-muted-foreground">
          Todos los empleados con su estado de promoción: <span className="text-foreground">{lista.length}</span> registros.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" disabled={loading || Boolean(error) || generando !== null}
          loading={generando === "pdf"} onClick={() => void descargar("pdf")}>
          <FileText aria-hidden="true" className="text-destructive" />Reporte PDF
        </Button>
        <Button type="button" variant="outline" disabled={loading || Boolean(error) || generando !== null}
          loading={generando === "excel"} onClick={() => void descargar("excel")}>
          <FileSpreadsheet aria-hidden="true" className="text-success" />Reporte Excel
        </Button>
      </div>
    </ModalBody>
  )
}

/** Reporte de Categorías desde las acciones rápidas: elige PDF o Excel. */
export function ReporteCategoriasDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <ResponsiveShell open={open} onClose={onClose} size="xs" title="Reporte de categorías">
      <ModalHeader title="Reporte de categorías" onClose={onClose} />
      {open && <ReporteCategorias />}
    </ResponsiveShell>
  )
}
