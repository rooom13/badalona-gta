import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
import basicSsl from '@vitejs/plugin-basic-ssl';

/**
 * Local disk cache middleware for ICGC Catalunya aerial orthophoto tiles.
 * Serves cached tiles from .cache/icgc-ortho/{z}/{x}/{y}.jpg in <1ms,
 * preventing repeated network latency and keeping 60 FPS smooth streaming!
 */
function icgcDiskCachePlugin(): Plugin {
  const cacheRoot = path.resolve('.cache/icgc-ortho');

  return {
    name: 'icgc-ortho-disk-cache',
    configureServer(server) {
      server.middlewares.use('/api/icgc-ortho', async (req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        const match = urlPath.match(/^\/(\d+)\/(\d+)\/(\d+)\.jpe?g$/);
        if (!match) return next();

        const [, z, x, y] = match;
        const localDir = path.join(cacheRoot, z, x);
        const localFile = path.join(localDir, `${y}.jpg`);

        try {
          const cached = await fs.readFile(localFile);
          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('X-Cache', 'HIT');
          res.end(cached);
          return;
        } catch {
          // Cache miss — fetch from ICGC WMTS and persist to local disk
        }

        try {
          const upstream = `https://geoserveis.icgc.cat/icc_mapesmultibase/noutm/wmts/orto/GRID3857/${z}/${x}/${y}.jpeg`;
          const upstreamRes = await fetch(upstream, {
            headers: { 'User-Agent': 'BadalonaGTA/4.0' },
          });
          if (!upstreamRes.ok) {
            res.statusCode = upstreamRes.status;
            res.end();
            return;
          }
          const buf = Buffer.from(await upstreamRes.arrayBuffer());
          await fs.mkdir(localDir, { recursive: true });
          await fs.writeFile(localFile, buf);

          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          res.setHeader('X-Cache', 'MISS');
          res.end(buf);
        } catch {
          res.statusCode = 502;
          res.end();
        }
      });

      // Client diagnostic log endpoint (prints phone/browser logs in dev terminal)
      server.middlewares.use('/api/client-log', (req, res) => {
        let body = '';
        req.on('data', (c) => {
          body += c;
        });
        req.on('end', () => {
          const ts = new Date().toLocaleTimeString('en-GB', { hour12: false });
          try {
            const p = JSON.parse(body);
            console.log(`[CLIENT-LOG ${ts}] [${p.tag}]`, p.detail);
          } catch {
            console.log(`[CLIENT-LOG ${ts}]`, body);
          }
          res.statusCode = 204;
          res.end();
        });
      });

      // Rewrite /models -> /models.html in dev server
      server.middlewares.use((req, _res, next) => {
        if (req.url === '/models' || req.url === '/models/') {
          req.url = '/models.html';
        }
        next();
      });
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  // Self-signed HTTPS only for the dev server (needed for phone gyroscope / DeviceOrientation)
  plugins: [icgcDiskCachePlugin(), basicSsl()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        main: path.resolve('index.html'),
        models: path.resolve('models.html'),
      },
    },
  },
});
