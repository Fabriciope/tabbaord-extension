/**
 * Empacota dist/ (gerado por `vite build --mode store`) em release/tabboard-<versão>.zip,
 * pronto para enviar no Chrome Web Store Developer Dashboard.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import AdmZip from 'adm-zip'

const manifest = JSON.parse(readFileSync('dist/manifest.json', 'utf8'))

if (manifest.key) {
  console.error('✗ dist/manifest.json contém "key". Rode `npm run package` (modo store), não `npm run build`.')
  process.exit(1)
}
for (const f of ['newtab.html', 'background.js', ...Object.values(manifest.icons)]) {
  if (!existsSync(`dist/${f}`)) {
    console.error(`✗ Arquivo ausente em dist/: ${f}`)
    process.exit(1)
  }
}

mkdirSync('release', { recursive: true })
const out = `release/tabboard-${manifest.version}.zip`
const zip = new AdmZip()
zip.addLocalFolder('dist')
zip.writeZip(out)

const kb = Math.round(zip.toBuffer().length / 1024)
console.log(`✓ ${out} (${kb} KB) — versão ${manifest.version}`)
