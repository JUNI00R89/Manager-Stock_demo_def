import { defineConfig, loadEnv } from 'vite'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'


function figmaAssetResolver() {
  return {
    name: 'figma-asset-resolver',
    resolveId(id: string) {
      if (id.startsWith('figma:asset/')) {
        const filename = id.replace('figma:asset/', '')
        return path.resolve(__dirname, 'src/assets', filename)
      }
    },
  }
}

// Escribe dist/sw.js con la lista de archivos de esta compilación, para que la web abra sin internet.
function offlineShell() {
  return {
    name: 'offline-shell',
    apply: 'build' as const,
    writeBundle(options: { dir?: string }, bundle: Record<string, unknown>) {
      const outDir = options.dir || path.resolve(__dirname, 'dist')
      const files = [...Object.keys(bundle), ...fs.readdirSync(path.resolve(__dirname, 'public'))]
        .filter(file => !file.endsWith('.map'))
        .map(file => '/' + file.replaceAll('\\', '/'))
        .sort()
      const version = crypto.createHash('sha1').update(files.join(',')).digest('hex').slice(0, 12)
      const worker = fs.readFileSync(path.resolve(__dirname, 'src/serviceWorker.js'), 'utf-8')
        .replace('self.__PRECACHE__', JSON.stringify(files))
        .replace('self.__VERSION__', JSON.stringify(version))
      fs.writeFileSync(path.join(outDir, 'sw.js'), worker)
    },
  }
}

// La app de escritorio "nube" sin dirección real abriría una app que no conecta a nada: mejor fallar al compilar.
function assertCloudApiUrl(mode: string) {
  if (mode !== 'nube' && mode !== 'android') return
  const url = loadEnv(mode, __dirname, 'VITE_').VITE_API_URL || ''
  if (!/^https:\/\/[^/]+\/api$/.test(url) || url.includes('TU-SERVICIO'))
    throw new Error(`Pon en .env.${mode} la dirección real del servidor, por ejemplo https://manager-stock.onrender.com/api (ahora: "${url}").`)
}

export default defineConfig(({ mode }) => (assertCloudApiUrl(mode), {
  plugins: [
    figmaAssetResolver(),
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
    offlineShell(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],
}))
