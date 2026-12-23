import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

// Endereço público, só para a imagem de prévia do link. Netlify e Railway informam o domínio no build;
// com domínio próprio, crie a variável SITE_URL (ex.: https://felipebarbosa.dev).
const dominio = process.env.SITE_URL || (process.env.NETLIFY && process.env.URL) || (process.env.RAILWAY_PUBLIC_DOMAIN && `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`);

// Caminhos relativos: o site abre em qualquer endereço, inclusive em subpasta.
export default defineConfig({
  site: dominio || undefined,
  build: { format: 'file', inlineStylesheets: 'always', assetsPrefix: '.', assets: 'codigo' },
  server: { port: 4330 }, // a 4321 fica livre para outros projetos Astro abertos ao mesmo tempo
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
  },
});
