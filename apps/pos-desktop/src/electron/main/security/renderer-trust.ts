/**
 * Which URLs count as "our own renderer".
 *
 * This is the single authority behind two separate defences — the navigation
 * guard in `security-policy.ts` and the sender check in the IPC router. They
 * must agree exactly: a URL the navigation guard permits but the IPC router
 * rejects produces a window that renders and then silently fails every call,
 * and the reverse is a privilege hole. One function, two callers.
 */
export interface RendererTrustPolicy {
  /**
   * Exact origins accepted, e.g. `http://localhost:5173`.
   * Populated only while the Vite dev server is running.
   */
  readonly origins: readonly string[];
  /**
   * Absolute `file:` URL of the renderer entry document in a build that serves
   * from disk. `undefined` when a dev server is in use, which makes `file:`
   * URLs untrusted during development.
   */
  readonly fileUrl: string | undefined;
}

/**
 * `file:` URLs have no meaningful origin — `new URL('file:///x').origin` is the
 * string `"null"` — so they cannot be compared the way an HTTP origin can.
 * Comparing the decoded pathname against the one document we actually load is
 * both correct and tighter than trusting the `file:` scheme as a whole, which
 * would extend trust to every file on the machine.
 */
function isSameFileDocument(candidate: URL, expected: URL): boolean {
  const normalise = (pathname: string): string => {
    const decoded = decodeURIComponent(pathname);
    // Windows and macOS filesystems are case-insensitive; a case-only
    // difference denotes the same file, not a different one.
    return process.platform === 'linux' ? decoded : decoded.toLowerCase();
  };

  return normalise(candidate.pathname) === normalise(expected.pathname);
}

export function isTrustedRendererUrl(
  url: string | undefined,
  policy: RendererTrustPolicy,
): boolean {
  if (url === undefined || url === '') {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol === 'file:') {
    if (policy.fileUrl === undefined) {
      return false;
    }
    return isSameFileDocument(parsed, new URL(policy.fileUrl));
  }

  return policy.origins.includes(parsed.origin);
}
