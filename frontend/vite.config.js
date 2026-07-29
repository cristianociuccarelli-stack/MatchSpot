import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Configurazione minima: usiamo il plugin ufficiale React (Fast Refresh + JSX).
// L'URL del backend viene passato a runtime tramite la variabile
// VITE_API_URL (vedi .env.example), cosi' la stessa build funziona sia in
// locale (docker-compose) sia su Render, cambiando solo la env var.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
});
