import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Publish the app beneath the existing restaurant site without replacing its homepage.
  base: '/Best-Portfolio-for-restaurant/pwa/',
});
