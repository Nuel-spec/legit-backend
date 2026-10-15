import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    const status = typeof error === 'object' && error !== null && 'type' in error
      ? error.type === 'entity.parse.failed' ? 400 : error.type === 'entity.too.large' ? 413 : 500 : 500;
    logger.error({ requestId: res.locals.requestId, status }, 'request failed');
    res.status(status).json({ error: { code: status === 400 ? 'INVALID_JSON' : status === 413 ? 'BODY_TOO_LARGE' : 'INTERNAL_ERROR',
      message: status === 400 ? 'Invalid JSON body' : status === 413 ? 'Request body too large' : 'Internal server error' }, meta: { requestId: res.locals.requestId } });
  };
}
