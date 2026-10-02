import type { D1Database, R2Bucket, Fetcher, ImagesBinding } from "@cloudflare/workers-types";

export type Env = {
  DB: D1Database;
  UPLOADS: R2Bucket;
  IMAGES: ImagesBinding;
  ASSETS: Fetcher;
  ADMIN_SETUP_KEY?: string;
};
export type User = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
};
export type Vars = { user: User };
