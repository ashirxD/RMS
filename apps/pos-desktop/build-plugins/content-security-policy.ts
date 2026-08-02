import type { Plugin } from 'vite';

/**
 * Marker in `index.html` that this plugin replaces with the policy meta tag.
 * Kept out of the HTML as a literal `<meta>` so the two environments cannot
 * accidentally ship the wrong one.
 */
const CSP_PLACEHOLDER = '<!--content-security-policy-->';

/**
 * Production policy.
 *
 * The renderer loads from `file://` in a packaged build and must never reach
 * the network — everything it needs is bundled. `connect-src 'self'` means a
 * compromised dependency has nowhere to exfiltrate order or payment data to.
 *
 * `'unsafe-inline'` is present for `style-src` only, because React writes
 * `style` attributes for layout. It is *not* present for `script-src`.
 */
const PRODUCTION_POLICY: readonly string[] = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
];

/**
 * Development policy.
 *
 * Vite's HMR client needs an inline module preamble, `eval` for the React
 * Refresh transform, and a WebSocket back to the dev server. These relaxations
 * exist only while `electron-vite dev` is running and are never built into a
 * packaged artefact.
 */
const DEVELOPMENT_POLICY: readonly string[] = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self' ws://localhost:* http://localhost:*",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
];

export interface ContentSecurityPolicyOptions {
  readonly isDevelopment: boolean;
}

/**
 * Injects an environment-appropriate Content-Security-Policy into the renderer
 * HTML at build time.
 *
 * A `<meta>` tag rather than an HTTP header because a packaged Electron app
 * serves the renderer over `file://`, where no response headers exist to attach
 * a policy to.
 */
export function contentSecurityPolicyPlugin(options: ContentSecurityPolicyOptions): Plugin {
  const policy = (options.isDevelopment ? DEVELOPMENT_POLICY : PRODUCTION_POLICY).join('; ');
  const metaTag = `<meta http-equiv="Content-Security-Policy" content="${policy}" />`;

  return {
    name: 'rms:content-security-policy',
    transformIndexHtml: {
      order: 'pre',
      handler(html: string): string {
        if (!html.includes(CSP_PLACEHOLDER)) {
          throw new Error(
            `index.html is missing the "${CSP_PLACEHOLDER}" placeholder; ` +
              'the renderer would ship without a Content-Security-Policy.',
          );
        }
        return html.replace(CSP_PLACEHOLDER, metaTag);
      },
    },
  };
}
