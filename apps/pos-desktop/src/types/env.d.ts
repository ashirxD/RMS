/**
 * Build-time environment variables, statically inlined by Vite.
 *
 * Declaring them here means a typo in `import.meta.env.VITE_APP_NMAE` is a
 * compile error rather than `undefined` at run time. Keep this in sync with
 * `.env.example` — that file is the human documentation, this is the contract.
 *
 * Every value is `string | undefined`, which is the truth: Vite substitutes
 * `undefined` for a variable that is absent from `.env`. Typing them as `string`
 * would hide a missing configuration behind a type assertion, which is exactly
 * the failure the Zod schemas exist to catch.
 */
interface ImportMetaEnv {
  /** Renderer — product name shown in the UI shell. */
  readonly VITE_APP_NAME: string | undefined;

  /** Main process — minimum log severity. */
  readonly MAIN_VITE_LOG_LEVEL: string | undefined;

  /** Main process — whether to open DevTools on launch. */
  readonly MAIN_VITE_OPEN_DEVTOOLS: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
