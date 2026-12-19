"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Checkbox } from "@/components/ui/checkbox"
import { ChoiceToggle } from "@/components/ui/choice-toggle"
import type { NuevoIngreso } from "@/lib/hooks"
import { buildRecontratacionData } from "@/lib/hooks/useRecontratacion"
import { imagenesListas } from "@/lib/imagenes-listas"
import { notify } from "@/lib/notify"
import { RESPUESTAS_FORMATO, textoFormato, type OpcionesImpresion } from "@/lib/recontratacion-impresion"
import { supabase } from "@/lib/supabase/client"
import RecontratacionPrint, { type RecontratacionPrintData } from "../recontratacion-print"

/** Lo que se elige antes de imprimir el formato de recontratación. */
export function OpcionesRecontratacion({ value, onChange }: {
  value: OpcionesImpresion
  onChange: (cambios: Partial<OpcionesImpresion>) => void
}) {
  return (
    <div className="grid gap-6 dense:gap-4">
      <ChoiceToggle id="reco-rg" label="RG-REC-048 requisitado y entregado" value={value.rg}
        options={RESPUESTAS_FORMATO} onChange={rg => onChange({ rg })} />
      <ChoiceToggle id="reco-autoriza" label="¿Autoriza contrato indeterminado?" value={value.autoriza}
        options={RESPUESTAS_FORMATO} onChange={autoriza => onChange({ autoriza })} />
      <label className="flex min-h-(--control-height) cursor-pointer items-center gap-3 text-body-md text-foreground">
        <Checkbox checked={value.observacion} onCheckedChange={checked => onChange({ observacion: checked === true })} />
        Mostrar «El área no entregó» en evaluaciones sin calificación
      </label>
    </div>
  )
}

/**
 * Imprime el formato de recontratación de un nuevo ingreso: lee su registro completo, arma el documento
 * y abre la impresión del navegador. `hoja` va en el JSX de quien lo usa (se monta en <body>, oculto en pantalla).
 */
export function useImprimirRecontratacion() {
  const [documento, setDocumento] = useState<{ data: RecontratacionPrintData; opciones: OpcionesImpresion } | null>(null)
  const [preparando, setPreparando] = useState(false)
  const hojaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!documento || !hojaRef.current) return
    let activo = true
    const terminar = () => {
      if (!activo) return
      setDocumento(null)
      setPreparando(false)
    }
    void imagenesListas(hojaRef.current).then(() => {
      if (!activo) return
      window.addEventListener("afterprint", terminar, { once: true })
      window.print()
    })
    return () => {
      activo = false
      window.removeEventListener("afterprint", terminar)
    }
  }, [documento])

  const imprimir = async (ingresoId: string, opciones: OpcionesImpresion) => {
    if (preparando) return
    setPreparando(true)
    try {
      const { data, error } = await supabase.from("nuevo_ingreso").select("*").eq("id", ingresoId).single()
      if (error || !data) throw error ?? new Error("Sin registro")
      setDocumento({ data: await buildRecontratacionData(data as NuevoIngreso), opciones })
    } catch {
      notify.error("No se pudo cargar el formato")
      setPreparando(false)
    }
  }

  // Reglas de .print-area en globals.css: solo lo ve la impresión.
  const hoja = documento && createPortal(
    <div ref={hojaRef} className="hidden print:block">
      <RecontratacionPrint
        data={documento.data}
        mostrarObservacionAreaNoEntrego={documento.opciones.observacion}
        rgEstado={textoFormato(documento.opciones.rg)}
        autorizacionContrato={textoFormato(documento.opciones.autoriza)}
      />
    </div>,
    document.body,
  )

  return { imprimir, preparando, hoja }
}
