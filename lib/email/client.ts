/**
 * Resend email client
 * Docs: https://resend.com/docs
 *
 * Set RESEND_API_KEY in .env.local
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { Resend } from 'resend'
import { birthdayEmailHtml, getBirthdayDisplayName } from './templates/birthday'

export const FROM_EMAIL = 'ViñoPlastic <cumpleanos@vinoplasticqro.xyz>'
const LOGO_CID = 'logo-vinoplastic'
let cachedLogo: Buffer | null = null

async function getLogoBuffer(): Promise<Buffer | null> {
  if (cachedLogo) return cachedLogo
  try {
    cachedLogo = await readFile(path.join(process.cwd(), 'public', 'logo-vino-plastic.png'))
    return cachedLogo
  } catch {
    return null
  }
}

export interface BirthdayEmailPayload {
  to: string
  nombre: string
  fechaNacimiento?: string | null
  baseUrl?: string | null
}

/**
 * Sends a birthday congratulations email to a collaborator.
 * Returns the Resend message id on success.
 */
export async function sendBirthdayEmail(
  payload: BirthdayEmailPayload,
): Promise<string> {
  const { to, nombre, fechaNacimiento, baseUrl } = payload

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    throw new Error('RESEND_API_KEY no está configurado')
  }

  const resend = new Resend(apiKey)
  const logoBuffer = await getLogoBuffer()
  const cleanBase = baseUrl ? baseUrl.replace(/\/+$/, '') : ''
  const logoSrc = logoBuffer ? `cid:${LOGO_CID}` : `${cleanBase}/logo-vino-plastic.png`

  const { data, error } = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject: `¡Feliz cumpleaños, ${getBirthdayDisplayName(nombre)}!`,
    html: birthdayEmailHtml({ nombre, fechaNacimiento, logoSrc }),
    attachments: logoBuffer
      ? [
          {
            filename: 'logo-vino-plastic.png',
            content: logoBuffer,
            contentType: 'image/png',
            contentId: LOGO_CID,
          },
        ]
      : undefined,
  })

  if (error) {
    throw new Error(`Resend error: ${JSON.stringify(error)}`)
  }

  return data?.id ?? 'sent'
}
