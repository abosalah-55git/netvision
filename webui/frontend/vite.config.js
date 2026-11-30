import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  base: "/static/console/",
  build: { outDir: "dist", emptyOutDir: true },
});
