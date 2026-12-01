import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig(({ mode }) => {
  // frontend/.env → BACKEND_URL (where /api/* is forwarded in development)
  const env = loadEnv(mode, process.cwd(), '');
  const backend = env.BACKEND_URL || 'http://127.0.0.1:4000';
  // `vite preview` (production on Railway): accept these hostnames. Comma-separated; default: Railway domains.
  const allowedHosts = (env.ALLOWED_HOSTS || '.up.railway.app').split(',').map((h) => h.trim()).filter(Boolean);

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      proxy: { '/api': backend },
    },
    // Serves the built app (npm run build) and forwards /api/* to the backend, same origin as in dev.
    preview: {
      port: Number(env.PORT) || 4173,
      proxy: { '/api': { target: backend, changeOrigin: true } },
      allowedHosts,
    },
  };
});
