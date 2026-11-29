/// <reference types="astro/client" />
/// <reference types="@cloudflare/workers-types" />

interface CloudflareRuntimeEnv {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  PUBLIC_SITE_URL?: string;
  R2_PUBLIC_BASE_URL?: string;
  ADMIN_DEV_BYPASS?: string;
  ADMIN_DEV_EMAIL?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  INGEST_API_TOKEN?: string;
  CLOUDFLARE_ZONE_ID?: string;
  CLOUDFLARE_CACHE_PURGE_TOKEN?: string;
}

declare namespace App {
  interface Locals {
    runtime: {
      env: CloudflareRuntimeEnv;
      ctx?: ExecutionContext;
    };
    adminUser?: {
      email: string;
      mode: 'cloudflare_access' | 'dev_bypass';
    };
  }
}
