import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// Built for the path /admin/ so the server can host it next to the customer site. Set VITE_BASE=/ to host it on its own domain.
export default defineConfig(({ command }) => ({
  base: process.env.VITE_BASE || (command === "build" ? "/admin/" : "/"),
  plugins: [react()],
  server: { port: 5174, proxy: { "/api": "http://localhost:5000" } },
}));
