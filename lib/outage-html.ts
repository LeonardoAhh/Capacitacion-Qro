/**
 * HTML estático y neutral para respuestas HTTP 503 del servidor (proxy.ts).
 * Sin fuentes de la app, sin tokens de Planta ni marca ViñoPlastic: usa fuente del sistema,
 * monoespaciada y solo el tema claro/oscuro del dispositivo.
 */
export function crearRequestId(ahora = new Date()): string {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("")
  return `iad1::${hex}-${ahora.getTime().toString(36)}`
}

export function formatoFechaUtc(ahora = new Date()): string {
  return `${ahora.toISOString().replace("T", " ").slice(0, 19)} UTC`
}

export function renderOutageHtml(requestId: string, timestamp: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <meta name="color-scheme" content="light dark">
  <link rel="icon" href="data:,">
  <title>503: SERVICE_UNAVAILABLE</title>
  <style>
    :root {
      --bg: #ffffff;
      --surface: #fafafa;
      --border: #e5e5e5;
      --fg: #171717;
      --muted: #525252;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0a0a0a;
        --surface: #111111;
        --border: #262626;
        --fg: #ededed;
        --muted: #a3a3a3;
      }
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      background: var(--bg);
      color: var(--fg);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    main {
      min-height: 100dvh;
      max-width: 34rem;
      margin: 0 auto;
      padding: 3rem 1.5rem;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 1.5rem;
    }
    .code {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.8125rem;
      line-height: 1.25rem;
      color: var(--muted);
    }
    h1 {
      margin: 0.75rem 0 0;
      font-size: 1.75rem;
      font-weight: 600;
      line-height: 2.25rem;
      letter-spacing: -0.02em;
    }
    .desc {
      margin: 0.75rem 0 0;
      font-size: 0.9375rem;
      line-height: 1.45rem;
      color: var(--muted);
    }
    dl {
      margin: 0;
      border: 1px solid var(--border);
      border-radius: 0.5rem;
      background: var(--surface);
      overflow: hidden;
      font-size: 0.8125rem;
      line-height: 1.25rem;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem 1rem;
    }
    .row + .row { border-top: 1px solid var(--border); }
    dt { color: var(--muted); }
    dd {
      margin: 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      color: var(--fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <main>
    <div>
      <p class="code">503 · SERVICE_UNAVAILABLE</p>
      <h1>Service Unavailable</h1>
      <p class="desc">The application server is temporarily unable to handle your request. Please try again later.</p>
    </div>
    <dl>
      <div class="row"><dt>Status</dt><dd>503 Service Unavailable</dd></div>
      <div class="row"><dt>Code</dt><dd>DEPLOYMENT_UNAVAILABLE</dd></div>
      <div class="row"><dt>ID</dt><dd>${requestId}</dd></div>
      <div class="row"><dt>Timestamp</dt><dd>${timestamp}</dd></div>
    </dl>
  </main>
</body>
</html>`
}
