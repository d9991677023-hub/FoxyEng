/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BASE_PATH?: string;
  readonly VITE_PUSH_SERVER_URL?: string;
  readonly VITE_VAPID_PUBLIC_KEY?: string;
  readonly VITE_TG_BOT_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
