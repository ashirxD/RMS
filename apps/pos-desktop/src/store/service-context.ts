import { createContext } from 'react';

import type { AppServices } from '@/services/container';

/**
 * Dependency-injection context for the renderer.
 *
 * Held in its own module, separate from the provider component, because Vite's
 * Fast Refresh can only hot-replace a module that exports components
 * exclusively. Mixing a context object into the provider file silently degrades
 * every edit in the app to a full reload.
 *
 * `null` rather than a default implementation, so that rendering a component
 * outside the provider fails loudly instead of silently talking to a stub.
 */
export const ServiceContext = createContext<AppServices | null>(null);
