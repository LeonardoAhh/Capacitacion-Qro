import type { Ref } from "react"
import { formatFechaCorta } from "@/lib/fechas"
import { FORMATOS_INGRESO, fechaLarga, type EmpleadoIngreso } from "@/lib/reclutamiento/ingresos"
import { cn } from "@/lib/utils"
import styles from "./formatos-ingreso-print.module.css"

export type FormatoIngreso = "credencial" | "contratos" | "lockers"

const { credencial: CREDENCIAL, contratos: CONTRATOS, lockers: LOCKERS } = FORMATOS_INGRESO

function enHojas<T>(lista: T[], tamano: number): T[][] {
  return Array.from({ length: Math.ceil(lista.length / tamano) }, (_, i) => lista.slice(i * tamano, (i + 1) * tamano))
}

/** Renglones en blanco hasta llenar la hoja, para que se vea como el formato en papel. */
const conVacios = (lista: EmpleadoIngreso[], minimo: number): (EmpleadoIngreso | null)[] =>
  [...lista, ...Array<null>(Math.max(0, minimo - lista.length)).fill(null)]

function TablaCredencial({ empleados, renglones, continuacion = false }: { empleados: EmpleadoIngreso[]; renglones: number; continuacion?: boolean }) {
  return (
    <table className={cn(styles.table, continuacion && styles.continuacion)}>
      <colgroup><col style={{ width: "16%" }} /><col style={{ width: "12%" }} /><col style={{ width: "27%" }} /><col style={{ width: "25%" }} /><col style={{ width: "20%" }} /></colgroup>
      <thead><tr><th scope="col">Fecha de ingreso</th><th scope="col">No. de emp.</th><th scope="col">Nombre</th><th scope="col">Puesto</th><th scope="col">Firma de recibido</th></tr></thead>
      <tbody>
        {conVacios(empleados, renglones).map((e, i) => (
          <tr key={e?.numero ?? `vacio-${i}`}>
            <td className={styles.center}>{e ? formatFechaCorta(e.fecha_ingreso) : ""}</td>
            <td className={styles.center}>{e?.numero ?? ""}</td>
            <td>{e?.nombre ?? ""}</td>
            <td className={styles.center}>{e?.puesto ?? ""}</td>
            <td />
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function PieControlado({ codigo, revision }: { codigo: string; revision: string }) {
  return <footer className={styles.footer}><span>{codigo}</span><span>{revision}</span></footer>
}

/** Responsiva de credencial (RG-REC-052): texto y 12 firmas en la primera hoja, 30 en las siguientes. */
function Credencial({ empleados, hoy }: { empleados: EmpleadoIngreso[]; hoy: string }) {
  const siguientes = enHojas(empleados.slice(CREDENCIAL.primeraHoja), CREDENCIAL.siguientesHojas)
  return <>
    <section className={styles.sheet}>
      <h1 className={styles.title}>{CREDENCIAL.titulo}</h1>
      <p className={styles.date}>{FORMATOS_INGRESO.lugar} a {fechaLarga(hoy)}.</p>
      <div className={styles.body}>
        <p>{CREDENCIAL.introduccion}</p>
        {CREDENCIAL.parrafos.map(parrafo => <p key={parrafo}>{parrafo}</p>)}
      </div>
      <h2 className={styles.enterados}>{CREDENCIAL.enterados}</h2>
      <TablaCredencial empleados={empleados.slice(0, CREDENCIAL.primeraHoja)} renglones={CREDENCIAL.primeraHoja} />
      <PieControlado codigo={CREDENCIAL.codigo} revision={CREDENCIAL.revision} />
    </section>
    {siguientes.map((hoja, i) => (
      <section key={i} className={styles.sheet}>
        <h1 className={styles.title}>{CREDENCIAL.titulo}</h1>
        <TablaCredencial empleados={hoja} renglones={CREDENCIAL.siguientesHojas} continuacion />
        <PieControlado codigo={CREDENCIAL.codigo} revision={CREDENCIAL.revision} />
      </section>
    ))}
  </>
}

/** Constancia de entrega de copia de contrato: 9 firmas por hoja. */
function Contratos({ empleados, semana, hoy }: { empleados: EmpleadoIngreso[]; semana: string; hoy: string }) {
  return enHojas(empleados, CONTRATOS.porHoja).map((hoja, i) => (
    <section key={i} className={styles.sheet}>
      <header className={styles.company}>
        <strong>{FORMATOS_INGRESO.empresa}</strong>
        <span>{FORMATOS_INGRESO.lugar} a {fechaLarga(hoy)}.</span>
      </header>
      <p className={styles.constancia}>{CONTRATOS.constancia} <strong>{semana}</strong>.</p>
      <table className={cn(styles.table, styles.contratos)}>
        <colgroup><col style={{ width: "16%" }} /><col style={{ width: "38%" }} /><col style={{ width: "20%" }} /><col style={{ width: "26%" }} /></colgroup>
        <thead><tr><th scope="col">No. Empleado</th><th scope="col">Nombre completo</th><th scope="col">Fecha de entrega</th><th scope="col">Firma</th></tr></thead>
        <tbody>
          {conVacios(hoja, CONTRATOS.porHoja).map((e, j) => (
            <tr key={e?.numero ?? `vacio-${j}`}><td className={styles.center}>{e?.numero ?? ""}</td><td>{e?.nombre ?? ""}</td><td /><td /></tr>
          ))}
        </tbody>
      </table>
      <footer className={styles.address}>{FORMATOS_INGRESO.domicilio}</footer>
    </section>
  ))
}

/** Texto con **partes** en negritas. */
const conNegritas = (texto: string) => texto.split("**").map((parte, i) => i % 2 ? <strong key={i}>{parte}</strong> : parte)

/** Entrega de locker (RG-REC-039): una hoja por empleado con su locker; la fecha de entrega queda para la baja. */
function Lockers({ empleados }: { empleados: EmpleadoIngreso[] }) {
  return empleados.map(e => (
    <section key={e.numero ?? e.nombre} className={styles.sheet}>
      <img src="/logo-vino-plastic.png" alt="" className={styles.logo} />
      <table className={cn(styles.table, styles.locker)}>
        <colgroup><col style={{ width: "35%" }} /><col style={{ width: "33%" }} /><col style={{ width: "32%" }} /></colgroup>
        <tbody>
          <tr><th colSpan={3} scope="colgroup">{LOCKERS.titulo}</th></tr>
          <tr>
            <td><strong>NO. DE COLABORADOR:</strong> {e.numero ?? ""}</td>
            <td><strong>NOMBRE:</strong> {e.nombre}</td>
            <td><strong>ÁREA:</strong> {e.area ?? ""}</td>
          </tr>
          <tr>
            <td><strong>NO. DE LOCKER:</strong> {e.locker ?? ""}</td>
            <td><strong>FECHA DE RECIBO:</strong> {formatFechaCorta(e.fecha_ingreso)}</td>
            <td><strong>FECHA DE ENTREGA:</strong></td>
          </tr>
        </tbody>
      </table>
      <p className={styles.lockerIntro}>{LOCKERS.introduccion} <strong>{LOCKERS.condicionesTitulo}</strong></p>
      <ol className={styles.condiciones}>
        {LOCKERS.condiciones.map(condicion => <li key={condicion}>{conNegritas(condicion)}</li>)}
      </ol>
      <div className={styles.observaciones}><strong>{LOCKERS.observaciones}</strong></div>
      <div className={styles.firmas}>
        {LOCKERS.firmas.map(firma => <p key={firma}>{firma}<br />Nombre y Firma</p>)}
      </div>
      <PieControlado codigo={LOCKERS.codigo} revision={LOCKERS.revision} />
    </section>
  ))
}

/** El formato elegido, oculto en pantalla; es lo único que sale al imprimir (.print-area). */
export function FormatosIngresoPrint({ ref, formato, empleados, semana, hoy }: {
  /** Para esperar el logo antes de imprimir. */
  ref?: Ref<HTMLDivElement>
  formato: FormatoIngreso
  empleados: EmpleadoIngreso[]
  /** Etiqueta de la semana para la constancia de contratos. */
  semana: string
  hoy: string
}) {
  return (
    <div ref={ref} className={cn("print-area hidden print:block", styles.root)} aria-hidden="true">
      <style>{"@media print { @page { size: letter portrait; margin: 0; } }"}</style>
      {formato === "credencial" ? <Credencial empleados={empleados} hoy={hoy} />
        : formato === "lockers" ? <Lockers empleados={empleados} />
        : <Contratos empleados={empleados} semana={semana} hoy={hoy} />}
    </div>
  )
}
