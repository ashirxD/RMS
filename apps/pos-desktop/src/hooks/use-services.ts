import { useContext } from 'react';

import type { AppServices } from '@/services/container';
import { ServiceContext } from '@/store/service-context';

/**
 * Access the injected application services.
 *
 * Throws rather than returning `null` so that consumers get a non-nullable
 * type. A missing provider is a wiring bug that should never reach production,
 * not a state components need to handle.
 */
export function useServices(): AppServices {
  const services = useContext(ServiceContext);

  if (services === null) {
    throw new Error('useServices() was called outside of <ServiceProvider>.');
  }

  return services;
}
