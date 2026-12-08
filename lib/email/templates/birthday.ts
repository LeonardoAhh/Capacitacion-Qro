import { COMPANY_NAME, COMPANY_SUBTITLE } from "@/lib/constants/company"
import { nombrePropio } from "@/lib/texto/nombre-propio"

export interface BirthdayTemplateProps {
  nombre: string
  fechaNacimiento?: string | null
  /** URL absoluta, ruta local (/logo-vino-plastic.png) o cid:logo-vinoplastic para clientes de correo. */
  logoSrc?: string | null
}

const THEME = {
  canvas: "#f6f6f6",
  paper: "#fbfbfa",
  ink: "#1d1d1f",
  muted: "#56565b",
  hairline: "#cdcdc9",
  primary: "#1463d8",
  primaryText: "#1152b4",
  gold: "#d98a12",
} as const

const PREPOSICIONES_APELLIDO = new Set([
  "DE",
  "DEL",
  "LA",
  "LAS",
  "LOS",
  "Y",
  "SAN",
  "SANTA",
  "VON",
  "VAN",
  "MC",
  "MAC",
])

const MESES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[
        character
      ] ?? character,
  )
}

function consumeSurname(words: string[], startIndex: number): number {
  let i = startIndex
  while (i < words.length && PREPOSICIONES_APELLIDO.has(words[i].toLocaleUpperCase("es-MX"))) {
    i += 1
  }
  if (i < words.length) i += 1
  return i
}

/** Extrae el nombre de pila completo de "APELLIDO_P APELLIDO_M NOMBRE(S)" y aplica `nombrePropio`. */
export function getBirthdayDisplayName(fullName: string) {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "Colaborador"
  if (words.length === 1) return nombrePropio(words[0])
  if (words.length === 2) return nombrePropio(words[1])

  const afterFirst = consumeSurname(words, 0)
  const afterSecond = consumeSurname(words, afterFirst)
  const givenTokens = afterSecond < words.length ? words.slice(afterSecond) : words.slice(-1)
  return nombrePropio(givenTokens.join(" "))
}

function formatBirthdayDayMonth(iso?: string | null): string | null {
  if (!iso) return null
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(iso.trim())
  if (!match) return null
  const monthIdx = Number(match[2]) - 1
  const day = Number(match[3])
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null
  return `${day} de ${MESES_ES[monthIdx]}`
}

export function birthdayEmailHtml({ nombre, fechaNacimiento, logoSrc }: BirthdayTemplateProps): string {
  const displayName = escapeHtml(getBirthdayDisplayName(nombre))
  const companyName = escapeHtml(COMPANY_NAME)
  const companySubtitle = escapeHtml(COMPANY_SUBTITLE)
  const dayMonth = formatBirthdayDayMonth(fechaNacimiento)
  const resolvedLogo = logoSrc?.trim() || "/logo-vino-plastic.png"
  const year = new Date().getFullYear()

  return `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="color-scheme" content="light" />
    <title>Feliz cumpleaños, ${displayName}</title>
    <style>
      @keyframes vpRise {
        0% { transform: translateY(10px); opacity: 0; }
        100% { transform: translateY(0); opacity: 1; }
      }
      @keyframes vpSweep {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }
      @keyframes vpConfettiL {
        0%, 100% { transform: translateY(0) rotate(0deg); opacity: 0.95; }
        50% { transform: translateY(10px) rotate(-18deg); opacity: 1; }
      }
      @keyframes vpConfettiR {
        0%, 100% { transform: translateY(0) rotate(0deg); opacity: 0.95; }
        50% { transform: translateY(10px) rotate(18deg); opacity: 1; }
      }
      .vp-enter {
        animation: vpRise 0.65s cubic-bezier(0.22, 1, 0.36, 1) both;
      }
      .vp-enter-delay {
        animation: vpRise 0.65s cubic-bezier(0.22, 1, 0.36, 1) 0.14s both;
      }
      .vp-ribbon {
        background: linear-gradient(90deg, ${THEME.primary} 0%, #3b82f6 42%, ${THEME.gold} 72%, ${THEME.primary} 100%);
        background-size: 220% 100%;
        animation: vpSweep 7s ease-in-out infinite;
      }
      .vp-c1 { animation: vpConfettiR 2.8s ease-in-out 0s infinite; }
      .vp-c2 { animation: vpConfettiL 3.2s ease-in-out 0.3s infinite; }
      .vp-c3 { animation: vpConfettiR 3.0s ease-in-out 0.6s infinite; }
      .vp-c4 { animation: vpConfettiL 2.7s ease-in-out 0.2s infinite; }
      .vp-c5 { animation: vpConfettiR 3.3s ease-in-out 0.5s infinite; }
      .vp-c6 { animation: vpConfettiL 2.9s ease-in-out 0.8s infinite; }
      .vp-c7 { animation: vpConfettiR 3.1s ease-in-out 0.1s infinite; }
      .vp-c8 { animation: vpConfettiL 2.8s ease-in-out 0.7s infinite; }
      @media only screen and (max-width: 600px) {
        .vp-outer { padding: 12px 8px !important; }
        .vp-pad { padding-left: 20px !important; padding-right: 20px !important; }
        .vp-h1 { font-size: 26px !important; line-height: 1.18 !important; }
      }
      @media (prefers-reduced-motion: reduce) {
        .vp-enter, .vp-enter-delay, .vp-ribbon, .vp-c1, .vp-c2, .vp-c3, .vp-c4, .vp-c5, .vp-c6, .vp-c7, .vp-c8 {
          animation: none !important;
          opacity: 1 !important;
          transform: none !important;
        }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;background:${THEME.canvas};color:${THEME.ink};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      Hoy celebramos contigo en ${companyName}, ${displayName}.
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;background:${THEME.canvas};">
      <tr>
        <td class="vp-outer" align="center" style="padding:36px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:560px;overflow:hidden;border:1px solid ${THEME.hairline};border-radius:8px;background:${THEME.paper};">
            <tr>
              <td class="vp-ribbon" style="height:3px;font-size:0;line-height:0;background-color:${THEME.primary};">&nbsp;</td>
            </tr>

            <tr>
              <td class="vp-pad" style="padding:14px 40px;border-bottom:1px solid ${THEME.hairline};">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td valign="middle">
                      <img src="${escapeHtml(resolvedLogo)}" alt="${companyName}" height="64" style="display:block;height:64px;width:auto;border:0;font-weight:600;font-size:15px;color:${THEME.ink};" />
                    </td>
                    <td align="right" valign="middle" style="font-size:13px;font-weight:500;color:${THEME.muted};font-variant-numeric:tabular-nums;">
                      ${dayMonth ? escapeHtml(dayMonth) : String(year)}
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td class="vp-pad" style="padding:28px 40px 36px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" aria-hidden="true" style="width:100%;margin:0 0 22px;">
                  <tr>
                    <td width="12.5%" align="left" valign="top" style="padding-top:2px;">
                      <span class="vp-c1" style="display:inline-block;width:7px;height:12px;border-radius:2px;background:${THEME.primary};"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:12px;">
                      <span class="vp-c2" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${THEME.gold};"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:4px;">
                      <span class="vp-c3" style="display:inline-block;width:10px;height:5px;border-radius:2px;background:#0e7c71;"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:14px;">
                      <span class="vp-c4" style="display:inline-block;width:6px;height:11px;border-radius:2px;background:#b8235f;"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:3px;">
                      <span class="vp-c5" style="display:inline-block;width:9px;height:5px;border-radius:2px;background:${THEME.gold};"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:11px;">
                      <span class="vp-c6" style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${THEME.primary};"></span>
                    </td>
                    <td width="12.5%" align="center" valign="top" style="padding-top:5px;">
                      <span class="vp-c7" style="display:inline-block;width:7px;height:12px;border-radius:2px;background:#0e7c71;"></span>
                    </td>
                    <td width="12.5%" align="right" valign="top" style="padding-top:13px;">
                      <span class="vp-c8" style="display:inline-block;width:9px;height:5px;border-radius:2px;background:#b8235f;"></span>
                    </td>
                  </tr>
                </table>

                <h1 class="vp-h1 vp-enter" style="margin:0 0 24px;font-size:34px;line-height:1.15;font-weight:600;letter-spacing:-0.025em;color:${THEME.ink};">
                  Feliz cumpleaños,<br />
                  <span style="color:${THEME.primaryText};">${displayName}.</span>
                </h1>

                <div class="vp-enter-delay">
                  <p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${THEME.ink};">
                    Hoy nos da mucho gusto celebrarte. Ojalá tengas un día tranquilo, buena comida y tiempo con los tuyos.
                  </p>
                  <p style="margin:0 0 32px;font-size:15px;line-height:1.65;color:${THEME.muted};">
                    Gracias por lo que haces todos los días en ${companyName}. Que este año que empieza venga con salud y buenos proyectos.
                  </p>
                  <p style="margin:0;font-size:15px;line-height:1.6;color:${THEME.ink};">
                    Un abrazo,<br />
                    <span style="color:${THEME.muted};">Recursos Humanos · ${companyName}</span>
                  </p>
                </div>
              </td>
            </tr>

            <tr>
              <td class="vp-pad" style="padding:18px 40px;border-top:1px solid ${THEME.hairline};font-size:12px;line-height:1.5;color:${THEME.muted};">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                  <tr>
                    <td>${companyName} · ${companySubtitle}</td>
                    <td align="right" style="font-variant-numeric:tabular-nums;">Querétaro · ${year}</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`
}
