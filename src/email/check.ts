import 'dotenv/config';
import { loadEmailConfig } from './config.js';
import { GmailEmailTransport } from './gmail.js';
try {
  const config = loadEmailConfig(process.env);
  if (config.transport !== 'gmail') throw new Error('Gmail required');
  await new GmailEmailTransport(config.user, config.password).verify();
  console.log('Gmail SMTP connection and authentication passed. No message sent; inbox delivery remains unverified.');
} catch {
  console.error('Gmail SMTP check failed. Check GMAIL_USER, Google App Password, account eligibility and network access.');
  process.exitCode = 1;
}
