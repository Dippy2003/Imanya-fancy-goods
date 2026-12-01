/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SITE_URL?: string;
  readonly VITE_WHATSAPP_STORE_NUMBER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
