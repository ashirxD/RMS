import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { ZodType } from 'zod';

import {
  APP_ERROR_CODES,
  type IpcChannel,
  type IpcRequest,
  type IpcResponse,
  type IpcResult,
} from '@rms/shared-types';
import { AppError, createId, err, ok, toSerializedError } from '@rms/shared-utils';

import type { AppConfig } from '@/electron/main/config/app-config';
import type { Logger } from '@/electron/main/logging/logger';
import { isTrustedRendererUrl } from '@/electron/main/security/renderer-trust';

/**
 * Everything a handler is given besides its validated payload.
 *
 * Handlers receive a scoped logger and a correlation id rather than reaching
 * for globals, which keeps them pure enough to unit test and makes a single
 * user action traceable end-to-end through the log.
 */
export interface IpcHandlerContext {
  readonly logger: Logger;
  readonly correlationId: string;
  readonly event: IpcMainInvokeEvent;
}

export type IpcHandler<TChannel extends IpcChannel> = (
  payload: IpcRequest<TChannel>,
  context: IpcHandlerContext,
) => IpcResponse<TChannel> | Promise<IpcResponse<TChannel>>;

export interface IpcRouter {
  /**
   * Bind a handler to a channel.
   *
   * The schema is mandatory. TypeScript guarantees the shape of a payload only
   * at compile time; the value arriving over IPC is attacker-controllable in
   * principle, so it is validated at run time before any handler sees it.
   */
  register<TChannel extends IpcChannel>(
    channel: TChannel,
    schema: ZodType<IpcRequest<TChannel>>,
    handler: IpcHandler<TChannel>,
  ): void;

  /** Remove every registered handler. Called during shutdown. */
  dispose(): void;
}

interface IpcRouterDependencies {
  readonly config: AppConfig;
  readonly logger: Logger;
}

/**
 * Verify the message came from our own renderer.
 *
 * Without this check, any frame the renderer is tricked into loading — an
 * iframe, a redirected navigation — could invoke privileged channels. The
 * navigation guards in `security-policy.ts` should already prevent that from
 * happening; this is the second line of defence at the point of privilege.
 */
function isTrustedSender(event: IpcMainInvokeEvent, config: AppConfig): boolean {
  return isTrustedRendererUrl(event.senderFrame?.url, config.rendererTrust);
}

/**
 * Wraps `ipcMain.handle` with the cross-cutting concerns every channel needs:
 * sender verification, schema validation, error flattening, and timing.
 *
 * Handlers therefore contain nothing but their use case — no try/catch, no
 * validation boilerplate, no logging ceremony. Adding a new concern (rate
 * limiting, an audit trail, a permission check) is a change to this one file
 * rather than to every handler.
 */
export function createIpcRouter(dependencies: IpcRouterDependencies): IpcRouter {
  const { config, logger } = dependencies;
  const routerLogger = logger.child('ipc');
  const registeredChannels = new Set<IpcChannel>();

  function register<TChannel extends IpcChannel>(
    channel: TChannel,
    schema: ZodType<IpcRequest<TChannel>>,
    handler: IpcHandler<TChannel>,
  ): void {
    if (registeredChannels.has(channel)) {
      throw new AppError(
        APP_ERROR_CODES.UNKNOWN,
        `IPC channel "${channel}" is already registered. Channels must be unique.`,
      );
    }
    registeredChannels.add(channel);

    ipcMain.handle(
      channel,
      async (event, rawPayload: unknown): Promise<IpcResult<IpcResponse<TChannel>>> => {
        const correlationId = createId();
        const channelLogger = routerLogger.child(channel);
        const startedAt = performance.now();

        if (!isTrustedSender(event, config)) {
          channelLogger.error('Rejected IPC call from an untrusted sender', {
            correlationId,
            senderUrl: event.senderFrame?.url,
          });
          return err({
            code: APP_ERROR_CODES.IPC_UNTRUSTED_SENDER,
            message: 'This request did not originate from the application window.',
          });
        }

        const validation = schema.safeParse(rawPayload);
        if (!validation.success) {
          channelLogger.warn('Rejected IPC payload that failed validation', {
            correlationId,
            issues: validation.error.issues,
          });
          return err({
            code: APP_ERROR_CODES.IPC_VALIDATION_FAILED,
            message: 'The request payload was not in the expected format.',
            details: validation.error.issues,
          });
        }

        try {
          const value = await handler(validation.data, {
            logger: channelLogger,
            correlationId,
            event,
          });
          channelLogger.debug('Handled', {
            correlationId,
            durationMs: Math.round(performance.now() - startedAt),
          });
          return ok(value);
        } catch (caught) {
          // The full error — stack included — stays in the main process log.
          // Only a sanitised envelope crosses to the renderer.
          channelLogger.error('Handler threw', { correlationId, error: caught });
          return err(toSerializedError(caught, APP_ERROR_CODES.IPC_HANDLER_FAILED));
        }
      },
    );

    routerLogger.debug('Registered channel', { channel });
  }

  function dispose(): void {
    for (const channel of registeredChannels) {
      ipcMain.removeHandler(channel);
    }
    registeredChannels.clear();
    routerLogger.debug('Disposed all channels');
  }

  return { register, dispose };
}
