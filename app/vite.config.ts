import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // The dataset lives in ../data, outside the app root.
  server: { fs: { allow: [".."] } },
});
