import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The built page goes to ../web, which the Python server serves. It is committed, so running the app needs no Node.
export default defineConfig({
  plugins: [react()],
  build: { outDir: "../web", emptyOutDir: true },
  server: { proxy: { "/api": "http://127.0.0.1:8000" } },
});
