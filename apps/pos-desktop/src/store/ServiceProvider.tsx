import type { ReactElement, ReactNode } from 'react';

import type { AppServices } from '@/services/container';

import { ServiceContext } from './service-context';

interface ServiceProviderProps {
  readonly services: AppServices;
  readonly children: ReactNode;
}

/**
 * Injects the renderer's application services into the React tree.
 *
 * Context rather than module-level singletons: a singleton imported directly by
 * a component welds that component to a concrete implementation, which makes it
 * untestable in isolation and impossible to render in a design review or a
 * component workbench without booting Electron.
 */
export function ServiceProvider({ services, children }: ServiceProviderProps): ReactElement {
  // `services` is created once at bootstrap and frozen, so there is no identity
  // churn to memoise away.
  return <ServiceContext.Provider value={services}>{children}</ServiceContext.Provider>;
}
