import type { D1Database, R2Bucket, Fetcher, ImagesBinding } from "@cloudflare/workers-types";
import type { Hono } from "hono";

export type Env = {
  DB: D1Database;
  UPLOADS: R2Bucket;
  IMAGES: ImagesBinding;
  ASSETS: Fetcher;
  ADMIN_SETUP_KEY?: string;
  ALLOW_USER_ACCESS?: string;
};
export type User = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
};
export type Vars = { user: User };
export type WorkerApp = Hono<{ Bindings: Env; Variables: Vars }>;
