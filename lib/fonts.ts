import { IBM_Plex_Sans } from "next/font/google"

// IBM Plex Sans (SIL Open Font License): pesos 400 (texto), 500 (etiquetas) y 600 (títulos). El 700
// solo lo usan los formatos impresos (sus negritas oficiales); en pantalla no se usa.
// Mide lo mismo que la Ubuntu anterior (ancho y altura de la x), así que la escala tipográfica,
// los pesos y los espaciados no cambian y ningún texto se recorta de más.
// next/font la descarga al compilar y la sirve desde la propia app: el navegador no consulta
// Google en tiempo de ejecución.
const fontSans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
})

export default fontSans
