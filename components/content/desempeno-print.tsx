"use client"

import {
  UMBRAL_CALIFICACION_APROBATORIA,
  type DesempenoData,
} from "@/lib/types/desempeno"
import { fechaParaImpresion, ponderacionParaImpresion, porcentajeParaImpresion } from "@/lib/desempeno/impresion"
import { HITOS_NUEVO_INGRESO } from "@/lib/desempeno/hitos-nuevo-ingreso"
import { firmaSrc } from "@/components/ui/signature-pad"
import type { FirmasPorRol, RolFirma } from "@/lib/desempeno/firmas"
import styles from "./desempeno-print.module.css"

interface Props {
  data: DesempenoData
  blankMode?: boolean
  /** Firmas en pantalla: van sobre su línea. Sin ellas queda el espacio para firmar a mano. */
  firmas?: FirmasPorRol
}

export default function DesempenoPrint({ data, blankMode, firmas = {} }: Props) {
  const objetivos = [...data.objetivos]
  while (objetivos.length < 5) {
    objetivos.push({
      numero: objetivos.length + 1,
      descripcion: "",
      resultado: "NA",
      porcentaje: "NA",
      comentarios: "",
    })
  }

  const pond = ponderacionParaImpresion(data)
  const resultado = (valor: number) => blankMode ? "\u00a0" : `${valor}%`
  const tieneCompromisos = !!(data.compromisos || data.fecha_revision || data.observaciones)

  const forzarSaltoCompromisos = !blankMode && pond.calificacionFinal < UMBRAL_CALIFICACION_APROBATORIA && tieneCompromisos

  const totalFilas =
    objetivos.length +
    data.cumplimiento_responsabilidades.length +
    data.competencias.length

  const isCompact = totalFilas <= 22

  return (
    <div
      data-testid="desempeno-print-root"
      className={`print-area ${styles.printRoot}${isCompact ? ` ${styles["printRoot--compact"]}` : ""}`}
    >
      {/* Tabla envolvente: el tfoot (registro RG-ADM) se repite
          al final de CADA página impresa */}
      <table className={styles.pageTable}>
        <tfoot>
          <tr>
            <td>
              <div className={`${styles.footerText} footer-print`}>
                <span>{data.tipo === "operativo" ? "RG-ADM-063" : "RG-ADM-062"}</span>
                <span>REV.03</span>
              </div>
            </td>
          </tr>
        </tfoot>
        <tbody>
          <tr>
            <td>

              {/* ── Header ─────────────────────────────────────────── */}
              <div className={styles.headerRow}>
                <div className={styles.headerLeft}>
                  <h1>EVALUACIÓN DE DESEMPEÑO PERSONAL {data.tipo === "operativo" ? "OPERATIVO" : "ADMINISTRATIVO"}</h1>
                  <p>Periodo de evaluación: <span className={styles.periodBadge}>{data.periodo}{data.hito_nuevo_ingreso ? ` · ${HITOS_NUEVO_INGRESO[data.hito_nuevo_ingreso - 1].etiqueta}` : ""}</span></p>
                </div>
                <div className={styles.headerRight}>
                  <img src="/logo-vino-plastic.png" alt="Logotipo de VIÑOPLASTIC" className={styles.logo} />
                </div>
              </div>

              {/* ── Ficha del evaluado ─────────────────────────────── */}
              <div className={styles.infoGridTop}>
                <div><strong>Nombre del evaluado:</strong> {data.nombre}</div>
                <div><strong>Puesto del evaluado:</strong> {data.puesto}</div>
                <div><strong>No. empleado:</strong> {data.numero_empleado}</div>
              </div>
              <div className={styles.infoGridBottom}>
                <div><strong>Nombre del evaluador:</strong> {data.evaluador_nombre}</div>
                <div><strong>Puesto del evaluador:</strong> {data.evaluador_puesto}</div>
              </div>

              {/* ── PARTE 1: Objetivos (40%) ───────────────────────── */}
              <div className={`${styles.sectionBlock} ${styles["sectionBlock--breakable"]}`}>
                <h3 className={styles.sectionHeader}>Cumplimiento de Objetivos 40%</h3>
                <table className={`${styles.table} ${styles.tableObjetivos}`}>
                  <caption className="sr-only">Objetivos SMART</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={styles.thCenter}>CRITERIO</th>
                      <th scope="col">OBJETIVOS SMART</th>
                      <th scope="col" className={styles.thCenter}>OBJETIVO</th>
                      <th scope="col" className={styles.thCenter}>% OBTENIDO</th>
                      <th scope="col">COMENTARIOS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {objetivos.map((obj, i) => (
                      <tr key={i}>
                        <td className={styles.tdCenter}>{i + 1}</td>
                        <td>{obj.descripcion}</td>
                        <td className={styles.tdCenter}>{blankMode ? "\u00a0" : obj.resultado || "NA"}</td>
                        <td className={styles.tdCenter}>{porcentajeParaImpresion(obj, blankMode)}</td>
                        <td>{obj.comentarios || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className={styles.resultRow}>
                  <span>RESULTADO PROMEDIO: <strong>{resultado(pond.promedioParte1)}</strong></span>
                  <span>RESULTADO PONDERADO: <strong>{resultado(pond.ponderadoParte1)}</strong></span>
                </div>
              </div>

              {/* ── PARTE 2: Responsabilidades (30%) ──────────────── */}
              <div className={`${styles.sectionBlock} ${styles["sectionBlock--breakable"]}`}>
                <h3 className={styles.sectionHeader}>Responsabilidades 30%</h3>
                <table className={`${styles.table} ${styles.tableObjetivos}`}>
                  <caption className="sr-only">Responsabilidades</caption>
                  <thead>
                    <tr>
                      <th scope="col">Cumplimiento de responsabilidades</th>
                      <th scope="col" className={styles.thCenter}>% CUMP</th>
                      <th scope="col" className={styles.thCenter}>EVALÚA</th>
                      <th scope="col">COMENTARIOS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.cumplimiento_responsabilidades.map((item, idx) => (
                      <tr key={idx}>
                        <td>{item.descripcion}</td>
                        <td className={styles.tdCenter}>{porcentajeParaImpresion(item, blankMode)}</td>
                        <td className={styles.tdCenter}>{item.evalua}</td>
                        <td>{item.comentarios || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className={styles.resultRow}>
                  <span>RESULTADO PROMEDIO: <strong>{resultado(pond.promedioParte2)}</strong></span>
                  <span>RESULTADO PONDERADO: <strong>{resultado(pond.ponderadoParte2)}</strong></span>
                </div>
              </div>

              {/* ── PARTE 3: Competencias Blandas (30%) ───────────── */}
              <div className={`${styles.sectionBlock} ${styles["sectionBlock--breakable"]}`}>
                <h3 className={styles.sectionHeader}>Competencias Blandas 30%</h3>
                <table className={`${styles.table} ${styles.tableCompetencias}`}>
                  <caption className="sr-only">Competencias Blandas</caption>
                  <thead>
                    <tr>
                      <th scope="col">Competencia</th>
                      <th scope="col">Descripción</th>
                      <th scope="col" className={styles.thCenter}>Calificación (0-4)</th>
                      <th scope="col" className={styles.thCenter}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.competencias.map((comp, idx) => (
                      <tr key={idx}>
                        <td className={styles.tdNormal}>{comp.nombre}</td>
                        <td className={styles.tdSmall}>{comp.descripcion}</td>
                        <td className={styles.tdCenter}>{blankMode ? "\u00a0" : comp.calificacion}</td>
                        <td className={styles.tdCenter}>{resultado(Math.round((comp.calificacion / 4) * 100))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className={styles.resultRow}>
                  <span>RESULTADO PROMEDIO: <strong>{resultado(pond.promedioParte3)}</strong></span>
                  <span>RESULTADO PONDERADO: <strong>{resultado(pond.ponderadoParte3)}</strong></span>
                </div>
              </div>

              {/* ── Bloque final ──────────────────────────────────── */}
              <div className={forzarSaltoCompromisos ? styles.pageBreakSection : styles.finalBlock}>

                {forzarSaltoCompromisos && (
                  <div className={styles.warningBox}>
                    En caso de obtener menos del {UMBRAL_CALIFICACION_APROBATORIA}% en esta evaluación, se deberán establecer compromisos y acuerdos.
                  </div>
                )}

                <div className={styles.calificacionBox}>
                  <span>CALIFICACIÓN TOTAL DEL PERIODO:</span>
                  <strong>{resultado(pond.calificacionFinal)}</strong>
                </div>

                {(tieneCompromisos || blankMode) && (
                  <div className={styles.notesSection}>
                    <div>
                      <strong>Compromisos / Acuerdos:</strong>
                      <p className={styles.preLine}>{data.compromisos || (blankMode ? "\u00A0" : "")}</p>
                    </div>
                    <div>
                      <strong>Fecha de revisión:</strong>
                      <p>{fechaParaImpresion(data.fecha_revision) || (blankMode ? "\u00A0" : "")}</p>
                    </div>
                    <div>
                      <strong>Observaciones:</strong>
                      <p className={styles.preLine}>{data.observaciones || (blankMode ? "\u00A0" : "")}</p>
                    </div>
                  </div>
                )}

                <div className={`${styles.signatureGrid} ${Object.keys(firmas).length ? styles.signatureGridSigned : ""}`}>
                  {([
                    ["evaluador", data.evaluador_nombre, "Firma Evaluador"],
                    ["evaluado", data.nombre, "Firma Evaluado"],
                    ["rh", "RH", "Firma Recursos Humanos"],
                  ] as const satisfies readonly (readonly [RolFirma, string, string])[]).map(([rol, nombre, leyenda]) => {
                    const firma = firmas[rol]
                    return (
                      <div key={rol}>
                        {firma && <img src={firmaSrc(firma.firma)} alt={`Firma de ${firma.nombre}`} className={styles.signatureImage} />}
                        <p className={styles.signatureName}>{firma?.nombre ?? nombre}</p>
                        <p>{leyenda}</p>
                      </div>
                    )
                  })}
                </div>
              </div>

            </td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
