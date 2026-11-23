/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL van je Supabase-project, bv. https://abcd.supabase.co (zie .env.example). */
  readonly VITE_SUPABASE_URL?: string;
  /** Publieke anon/publishable key van je Supabase-project. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
