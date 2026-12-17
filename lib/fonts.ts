import { IBM_Plex_Sans, Source_Sans_3 } from "next/font/google"

// IBM Plex Sans (SIL OFL): fuente base. Pesos 400 (texto), 500 (etiquetas) y 600 (títulos); el 700
// lo usan los formatos impresos. next/font la descarga al compilar y la sirve la propia app.
const fontSans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans",
  display: "swap",
})

// Source Sans 3 (SIL OFL): alternativa de Ajustes › Apariencia. Sin precarga: solo se descarga si
// alguien la elige. Inter sigue solo para impresiones ("Inter Print").
export const fontSourceSans = Source_Sans_3({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-source-sans",
  display: "swap",
  preload: false,
})

export default fontSans
