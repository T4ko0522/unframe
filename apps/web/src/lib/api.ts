import { hc } from "hono/client";
import type { AppType } from "@unframe/backend";

const BASE_URL = import.meta.env.VITE_API_URL;

export const api = hc<AppType>(BASE_URL);
