import { defineConfig } from "tsdown";

export default defineConfig({
  entry: ["src/api/index.ts", "src/db/index.ts"],
  format: ["esm"],
  dts: true,
  clean: true,
  sourcemap: true,
});
