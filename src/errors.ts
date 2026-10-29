import type { ErrorRequestHandler } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import { AuthError } from './auth/service.js';
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    if (error instanceof Error && error.message === 'Queue limit reached.') {
      res.set('Retry-After', '1').status(503).json({error:{code:'DATABASE_BUSY',message:'Service busy; retry shortly'},meta:{requestId:res.locals.requestId}});
      return;
    }
    if (error instanceof AuthError || error instanceof ZodError) {
      const status = error instanceof AuthError ? error.status : 400;
      const code = error instanceof AuthError ? error.code : 'INVALID_INPUT';
      if (status === 429) res.set('Retry-After', '900');
      res.status(status).json({ error: { code, message: code === 'INVALID_INPUT' ? 'Invalid request input' : 'Request could not be completed' }, meta: { requestId: res.locals.requestId } });
      return;
    }
    const status = typeof error === 'object' && error !== null && 'type' in error
      ? error.type === 'entity.parse.failed' ? 400 : error.type === 'entity.too.large' ? 413 : 500 : 500;
    logger.error({ requestId: res.locals.requestId, status }, 'request failed');
    res.status(status).json({ error: { code: status === 400 ? 'INVALID_JSON' : status === 413 ? 'BODY_TOO_LARGE' : 'INTERNAL_ERROR',
      message: status === 400 ? 'Invalid JSON body' : status === 413 ? 'Request body too large' : 'Internal server error' }, meta: { requestId: res.locals.requestId } });
  };
}
