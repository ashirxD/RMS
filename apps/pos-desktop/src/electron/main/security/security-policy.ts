import { app, shell, type WebContents } from 'electron';

import type { AppConfig } from '../config/app-config';
import type { Logger } from '../logging/logger';
import { isTrustedRendererUrl } from './renderer-trust';

/**
 * Permissions the renderer is allowed to request.
 *
 * Empty by design: a point-of-sale UI needs no camera, microphone, geolocation,
 * notifications or clipboard-read access. Anything a future feature genuinely
 * requires is added here deliberately and reviewed, rather than granted by
 * default.
 */
const GRANTED_PERMISSIONS: readonly string[] = Object.freeze([]);

/** Protocols we are willing to hand to the operating system's default handler. */
const EXTERNALLY_OPENABLE_PROTOCOLS: readonly string[] = Object.freeze(['https:', 'mailto:']);

interface SecurityPolicyDependencies {
  readonly config: AppConfig;
  readonly logger: Logger;
}

/**
 * Apply defence-in-depth policies to a set of web contents.
 *
 * `contextIsolation` and `sandbox` already block the direct routes into Node.
 * These handlers close the indirect ones: a malicious or compromised script
 * that cannot call `require` can still try to navigate the window to a page it
 * controls, spawn a popup with different `webPreferences`, or attach a debugger
 * — all of which are denied here.
 */
function hardenWebContents(contents: WebContents, dependencies: SecurityPolicyDependencies): void {
  const { config, logger } = dependencies;

  // 1. Refuse to navigate the application window away from the renderer.
  contents.on('will-navigate', (event, url) => {
    if (!isTrustedRendererUrl(url, config.rendererTrust)) {
      event.preventDefault();
      logger.warn('Blocked navigation to an untrusted URL', { url });
    }
  });

  // 2. Never open a native popup. Route legitimate external links to the OS
  //    browser, where they are outside the app's privilege boundary.
  contents.setWindowOpenHandler(({ url }) => {
    let protocol: string;
    try {
      protocol = new URL(url).protocol;
    } catch {
      logger.warn('Blocked window.open with a malformed URL', { url });
      return { action: 'deny' };
    }

    if (EXTERNALLY_OPENABLE_PROTOCOLS.includes(protocol)) {
      void shell.openExternal(url);
    } else {
      logger.warn('Blocked window.open for a disallowed protocol', { url, protocol });
    }

    return { action: 'deny' };
  });

  // 3. Reject any attempt to create a webview — an easy privilege-escalation
  //    vector if a tag is ever injected into the DOM.
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
    logger.warn('Blocked <webview> attachment');
  });

  // 4. Deny every permission request by default.
  contents.session.setPermissionRequestHandler((_contents, permission, callback) => {
    const granted = GRANTED_PERMISSIONS.includes(permission);
    if (!granted) {
      logger.warn('Denied permission request', { permission });
    }
    callback(granted);
  });

  contents.session.setPermissionCheckHandler((_contents, permission) =>
    GRANTED_PERMISSIONS.includes(permission),
  );
}

/**
 * Install application-wide security policy.
 *
 * Registered against `web-contents-created` rather than against a single window
 * so that any future window — a customer-facing display, a print preview —
 * inherits the same rules automatically instead of relying on the author to
 * remember.
 */
export function applySecurityPolicy(dependencies: SecurityPolicyDependencies): void {
  app.on('web-contents-created', (_event, contents) => {
    hardenWebContents(contents, dependencies);
  });

  dependencies.logger.info('Security policy installed', {
    trustedOrigins: dependencies.config.rendererTrust.origins,
    trustedFileUrl: dependencies.config.rendererTrust.fileUrl,
  });
}
