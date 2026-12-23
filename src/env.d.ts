/** Environment variables read from `import.meta.env`. */
interface ImportMetaEnv {
  /** Turnstile site key for the dev server, set in `.env`. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
