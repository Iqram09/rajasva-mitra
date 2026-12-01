/**
 * Storage driver implementations (no Next.js dependencies, so the seed script and
 * tests can use them directly). The app selects one in ./index.ts.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** Short-lived signed URL, or null when the driver streams through the app instead. */
  signedUrl(key: string, expiresInSeconds: number, downloadName?: string): Promise<string | null>;
}

const SAFE_KEY = /^[a-zA-Z0-9/_.-]+$/;

export function assertSafeKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..") || key.startsWith("/")) {
    throw new Error("Unsafe storage key");
  }
}

export class LocalStorage implements StorageDriver {
  constructor(private readonly root: string) {}
  private resolve(key: string) {
    assertSafeKey(key);
    return path.join(this.root, ...key.split("/"));
  }
  async put(key: string, body: Buffer) {
    const file = this.resolve(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
  }
  async get(key: string) {
    return readFile(this.resolve(key));
  }
  async signedUrl() {
    return null;
  }
}

export class SupabaseStorage implements StorageDriver {
  private client: SupabaseClient;
  constructor(
    url: string,
    serviceKey: string,
    private readonly bucket: string,
  ) {
    this.client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  /** Creates the bucket as PRIVATE if it does not exist (used by the seed script). */
  async ensurePrivateBucket() {
    const { data } = await this.client.storage.getBucket(this.bucket);
    if (data) {
      if (data.public) throw new Error(`Bucket ${this.bucket} is public; it must be private.`);
      return;
    }
    const { error } = await this.client.storage.createBucket(this.bucket, { public: false, fileSizeLimit: 5 * 1024 * 1024 });
    if (error) throw new Error(`Could not create bucket: ${error.message}`);
  }
  async put(key: string, body: Buffer, contentType: string) {
    assertSafeKey(key);
    const { error } = await this.client.storage.from(this.bucket).upload(key, body, { contentType, upsert: true });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }
  async get(key: string) {
    assertSafeKey(key);
    const { data, error } = await this.client.storage.from(this.bucket).download(key);
    if (error || !data) throw new Error(`Storage download failed: ${error?.message ?? "no data"}`);
    return Buffer.from(await data.arrayBuffer());
  }
  async signedUrl(key: string, expiresInSeconds: number, downloadName?: string) {
    assertSafeKey(key);
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(key, expiresInSeconds, downloadName ? { download: downloadName } : undefined);
    if (error || !data) throw new Error(`Signed URL failed: ${error?.message ?? "no data"}`);
    return data.signedUrl;
  }
}
