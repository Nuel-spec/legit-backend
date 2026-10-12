import pino from 'pino';
export function createLogger(level = 'info', destination?: pino.DestinationStream) {
  const options: pino.LoggerOptions = { level, base: undefined,
    redact: { paths: ['password', 'token', 'authorization', 'cookie', 'secret', 'db.password', 'req.headers.authorization', 'req.headers.cookie'], censor: '[REDACTED]' } };
  return destination ? pino(options, destination) : pino(options);
}
