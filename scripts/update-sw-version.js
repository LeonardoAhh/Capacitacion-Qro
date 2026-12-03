const fs   = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const swPath  = path.join(__dirname, '../public/sw.js');
const tmpPath = swPath + '.tmp';

// ── Validar que el archivo existe antes de intentar leerlo ──────────
if (!fs.existsSync(swPath)) {
  console.error(`❌ No se encontró sw.js en: ${swPath}`);
  process.exit(1);
}

// Usa la fecha ISO del último commit para conservar el caché de Next/Turbopack
// entre compilaciones del mismo código y actualizar sw.js en cada deploy nuevo.
function resolverVersion() {
  try {
    const commitDate = execFileSync('git', ['log', '-1', '--format=%cI'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (commitDate) return commitDate;
  } catch {
    // Sin git disponible: cae al SHA de Vercel o a la fecha actual.
  }
  return (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || new Date().toISOString();
}

const version = resolverVersion();

try {
  let swContent = fs.readFileSync(swPath, 'utf8');

  // Cubre line endings de Windows (\r\n) y Unix (\n)
  const timestampRegex = /^\/\/ TIMESTAMP: (.+)\r?\n/m;
  const currentMatch   = swContent.match(timestampRegex);
  if (currentMatch && currentMatch[1].trim() === version) {
    console.log(`✅ [Service Worker] Versión sin cambios: ${version}`);
    process.exit(0);
  }

  const newTimestamp = `// TIMESTAMP: ${version}\n`;
  swContent = currentMatch
    ? swContent.replace(timestampRegex, newTimestamp)   // reemplaza existente
    : newTimestamp + swContent;                         // inserta al inicio

  // Escritura atómica: escribe en .tmp y luego renombra
  // Si writeFileSync falla, el sw.js original queda intacto
  fs.writeFileSync(tmpPath, swContent, 'utf8');
  fs.renameSync(tmpPath, swPath);

  console.log(`✅ [Service Worker] Versión actualizada: ${version}`);
} catch (error) {
  // Limpiar el .tmp si quedó huérfano
  if (fs.existsSync(tmpPath)) {
    try { fs.unlinkSync(tmpPath); } catch { /* ignorar error secundario */ }
  }
  console.error('❌ Error al actualizar sw.js:', error);
  process.exit(1);
}
