import type { Bindings } from "./lib/env";
import type { DB } from "./lib/db";
import type { Logger } from "./lib/logger";
import type { Storage } from "./lib/storage";

export type { Bindings };

export interface Variables {
  db: DB;
  storage: Storage;
  logger: Logger;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
