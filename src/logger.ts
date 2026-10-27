import pino from 'pino';
export function createLogger(level = 'info', destination?: pino.DestinationStream) {
  const options: pino.LoggerOptions = { level, base: undefined,
    redact: { paths: ['password', 'token', 'guestToken', 'orderToken', 'authorization', 'cookie', 'secret', 'db.password', 'req.headers.authorization', 'req.headers.cookie', 'req.headers["x-guest-token"]', 'req.headers["x-order-token"]', 'req.body.guestToken'], censor: '[REDACTED]' } };
  return destination ? pino(options, destination) : pino(options);
}
