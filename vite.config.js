import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Proyecto desplegable en Vercel tal cual (framework: Vite, salida: dist).
export default defineConfig({
  plugins: [react()],
});
