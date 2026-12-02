import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    __VERCEL_DEPLOYMENT__: JSON.stringify(process.env.VERCEL === '1')
  }
});
