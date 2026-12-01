import "server-only";
import path from "node:path";
import { env } from "@/lib/env";
import { LocalStorage, SupabaseStorage, type StorageDriver } from "./drivers";

/**
 * Private document storage.
 *  - "local": files on disk under LOCAL_STORAGE_DIR (development / tests only).
 *  - "supabase": a PRIVATE Supabase Storage bucket. Objects are never public; officers
 *    receive a 60-second signed URL only after the server checks their access.
 */
let driver: StorageDriver | undefined;

export function storage(): StorageDriver {
  if (driver) return driver;
  const e = env();
  driver =
    e.STORAGE_DRIVER === "supabase"
      ? new SupabaseStorage(e.SUPABASE_URL!, e.SUPABASE_SERVICE_ROLE_KEY!, e.SUPABASE_STORAGE_BUCKET)
      : new LocalStorage(path.resolve(process.cwd(), e.LOCAL_STORAGE_DIR));
  return driver;
}

/** Test hook. */
export function setStorageDriver(d: StorageDriver | undefined) {
  driver = d;
}

export type { StorageDriver };
