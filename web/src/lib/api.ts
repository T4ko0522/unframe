import { hc } from "hono/client";

// backend は現状 `export default app` のみで AppType 名前付き export がない。
// TODO: backend/src/index.ts に `export type AppType = typeof app` を追加し、
//       下記を `import type { AppType } from "@unframe/backend"` に置き換える。
type AppType = typeof import("@unframe/backend").default;

const BASE_URL = import.meta.env.VITE_API_URL;

export const api = hc<AppType>(BASE_URL);
