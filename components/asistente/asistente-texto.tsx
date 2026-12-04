"use client"

import { Fragment, type ReactNode } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { analizarMarkdown, formatearCantidad, textoEstable, type BloqueMarkdown } from "@/lib/asistente/markdown"
import { cn } from "@/lib/utils"
import { BotonCopiar } from "./asistente-acciones"

/** **Negritas** y `código` en línea, sin HTML crudo. */
function enLinea(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((parte, index) => {
    if (parte.startsWith("**") && parte.endsWith("**") && parte.length > 4) {
      return <strong key={index} className="font-semibold text-foreground">{parte.slice(2, -2)}</strong>
    }
    if (parte.startsWith("`") && parte.endsWith("`") && parte.length > 2) {
      return <code key={index} className="rounded-sm bg-muted px-1 py-0.5 text-body-sm text-foreground">{parte.slice(1, -1)}</code>
    }
    return <Fragment key={index}>{parte}</Fragment>
  })
}

function Bloque({ bloque }: { bloque: BloqueMarkdown }) {
  switch (bloque.tipo) {
    case "titulo":
      return <p className="text-label-sm text-foreground">{enLinea(bloque.texto)}</p>
    case "lista": {
      const Lista = bloque.numerada ? "ol" : "ul"
      return (
        <Lista className={cn("space-y-1 pl-4", bloque.numerada ? "list-decimal" : "list-disc")}>
          {bloque.items.map((item, i) => <li key={i}>{enLinea(item)}</li>)}
        </Lista>
      )
    }
    case "tabla":
      // Tabla plana dentro del chat: solo la línea fina, sin sombra (ya está sobre una superficie).
      return (
        <div className="overflow-hidden rounded-md border">
          <Table className="text-body-sm">
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                {bloque.encabezados.map((encabezado, col) => (
                  <TableHead key={col} scope="col" className={cn("text-eyebrow uppercase", bloque.numericas[col] && "text-right")}>
                    {enLinea(encabezado)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {bloque.filas.map((fila, i) => (
                <TableRow key={i}>
                  {fila.map((celda, col) => (
                    <TableCell key={col} className={cn(bloque.numericas[col] && "text-right tabular-nums")}>
                      {enLinea(bloque.numericas[col] ? formatearCantidad(celda, bloque.encabezados[col]) : celda)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )
    case "mensaje":
      // Lo que se pega en un correo o chat va aparte, tal cual, con su propio Copiar.
      return (
        <div className="rounded-md border bg-background">
          <p className="whitespace-pre-wrap break-words px-3 pt-2.5 pb-1">{bloque.texto}</p>
          <div className="flex justify-end px-1.5 pb-1">
            <BotonCopiar texto={bloque.texto} nombre="mensaje" />
          </div>
        </div>
      )
    case "parrafo":
      return (
        <p className="break-words">
          {bloque.lineas.map((linea, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {enLinea(linea)}
            </Fragment>
          ))}
        </p>
      )
  }
}

/** Respuesta del asistente con su formato: párrafos, títulos, listas, tablas y mensajes para copiar. */
export function AsistenteTexto({ texto, enCurso = false }: { texto: string; enCurso?: boolean }) {
  return (
    <div className="space-y-2 text-body-sm leading-relaxed text-foreground">
      {analizarMarkdown(enCurso ? textoEstable(texto) : texto).map((bloque, i) => <Bloque key={i} bloque={bloque} />)}
    </div>
  )
}
