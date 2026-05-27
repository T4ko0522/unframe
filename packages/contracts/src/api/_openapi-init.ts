import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

// Zod の prototype に .openapi() を生やす。idempotent なので
// @hono/zod-openapi 側で既に呼ばれていても問題ない。
// この副作用 import を介して、contracts package の各 schema が
// .openapi("Name", { description, example }) を使えるようになる。
extendZodWithOpenApi(z);
