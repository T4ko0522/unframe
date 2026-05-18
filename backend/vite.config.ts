import devServer from "@hono/vite-dev-server";
import nodeAdapter from "@hono/vite-dev-server/node";
import build from "@hono/vite-build/node";
import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: 3000,
  },
  plugins: [
    devServer({
      entry: "src/index.ts",
      adapter: nodeAdapter,
    }),
    build({
      entry: "src/server.ts",
      outputDir: "dist",
    }),
  ],
});
