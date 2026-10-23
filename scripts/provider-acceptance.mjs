// Retained compatibility entry point; use the configured TypeScript SMTP check.
process.stderr.write('Use npm run test:provider for Gmail SMTP authentication. Actual inbox receipt and token consumption must be verified separately; SMTP authentication alone is not provider acceptance.\n');
process.exitCode = 1;
