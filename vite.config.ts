import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function collectDistAssets(distDir: string, currentDir = distDir): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, {withFileTypes: true})) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistAssets(distDir, fullPath));
    } else {
      const rel = '/' + path.relative(distDir, fullPath).replace(/\\/g, '/');
      if (rel === '/sw.js' || rel.endsWith('.map')) {
        continue;
      }
      results.push(rel);
    }
  }
  return results;
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs still resolve in production.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Collects all dist assets, hashes actual file contents, emits version.json,
      // and injects hash/precache list into dist/sw.js and dist/index.html.
      {
        name: 'inject-sw-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const swPath = path.join(distDir, 'sw.js');
          const indexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(distDir) || !fs.existsSync(swPath)) {
            return;
          }
          const collected = collectDistAssets(distDir)
            .filter((rel) => rel !== '/version.json')
            .sort();
          const assets = Array.from(new Set(['/', ...collected])).sort();

          // Hash actual file contents so any change (HTML, manifest, icons, JS, CSS) forces a new SW version.
          const hasher = crypto.createHash('sha256');
          for (const rel of collected) {
            const fullPath = path.join(distDir, rel.slice(1));
            hasher.update(rel);
            hasher.update('\0');
            hasher.update(fs.readFileSync(fullPath));
            hasher.update('\0');
          }
          const hash = hasher.digest('hex').slice(0, 12);

          if (fs.existsSync(indexPath)) {
            const htmlSource = fs
              .readFileSync(indexPath, 'utf8')
              .replaceAll('__APP_BUILD_HASH__', hash);
            fs.writeFileSync(indexPath, htmlSource, 'utf8');
          }

          const swSource = fs
            .readFileSync(swPath, 'utf8')
            .replaceAll('__BUILD_HASH__', hash)
            .replace('__PRECACHE_URLS__', JSON.stringify(assets));
          fs.writeFileSync(swPath, swSource, 'utf8');

          const versionPayload = JSON.stringify({
            hash,
            builtAt: new Date().toISOString(),
          });
          fs.writeFileSync(path.join(distDir, 'version.json'), versionPayload, 'utf8');
        },
      },
    ],
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: {
          minify: {
            compress: {
              dropConsole: true,
              dropDebugger: true,
            },
          },
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              {
                name: 'icons-vendor',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              },
              {
                name: 'qrcode-vendor',
                test: /[\\/]node_modules[\\/](qrcode|dijkstrajs|pngjs)[\\/]/,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
