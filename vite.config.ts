import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * 3D Laboratoriya is a separate app built into public/laboratoriya/ (see the labaratoriya
 * project's `npm run build:maktab`). Its own router handles /laboratoriya/*, so in dev every
 * page address under it gets that app's index.html; real files there are served as usual.
 */
function laboratoriya(): Plugin {
  return {
    name: 'laboratoriya-spa',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        if (path === '/laboratoriya' || (path.startsWith('/laboratoriya/') && !/\.[a-z0-9]+$/i.test(path)))
          req.url = '/laboratoriya/index.html'
        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [laboratoriya(), react()],
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      '/api': 'http://localhost:5000'
    }
  }
})
