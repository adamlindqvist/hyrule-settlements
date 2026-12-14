import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base so the build works under a GitHub Pages project path
// (e.g. /hyrule-settlements/) as well as at a domain root.
export default defineConfig({
  base: './',
  plugins: [react()],
})
