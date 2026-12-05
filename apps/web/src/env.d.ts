/// <reference types="astro/client" />
/// <reference types="@cloudflare/workers-types" />

interface CloudflareRuntimeEnv {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  PUBLIC_SITE_URL?: string;
  R2_PUBLIC_BASE_URL?: string;
  INGEST_API_TOKEN?: string;
  EDITOR_PASSWORD?: string;
  RANKING_HASH_SALT?: string;
}

declare namespace App {
  interface Locals {
    runtime: {
      env: CloudflareRuntimeEnv;
      ctx?: ExecutionContext;
    };
  }
}
