import type { ReactElement } from 'react';
import { RouterProvider } from 'react-router';

import { createAppServices } from '@/services/container';
import { router } from '@/routes/router';
import { ServiceProvider } from '@/store/ServiceProvider';

/**
 * Constructed once, at module evaluation, and frozen.
 *
 * Services are stateless facades over the IPC bridge, so a single instance for
 * the lifetime of the window is correct — and a stable identity keeps it out of
 * every dependency array in the tree.
 */
const services = createAppServices();

export function App(): ReactElement {
  return (
    <ServiceProvider services={services}>
      <RouterProvider router={router} />
    </ServiceProvider>
  );
}
