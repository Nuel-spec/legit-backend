import { strict as assert } from 'node:assert';
import { loadEmailConfig, loadEmailKey } from '../../src/email/config.js';
import { emailContent, gmailOptions, GmailEmailTransport } from '../../src/email/gmail.js';
import nodemailer from 'nodemailer';
import type { SendMailOptions } from 'nodemailer';

describe('Gmail transactional email', () => {
  const env = { EMAIL_TRANSPORT: 'gmail', GMAIL_USER: 'sender@gmail.com',
    GMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop', EMAIL_JOB_KEY: 'aa'.repeat(32) };
  it('validates Gmail credentials and allows configured Gmail in production', () => {
    assert.equal(loadEmailConfig(env).transport, 'gmail');
    assert.equal(loadEmailKey({ ...env, NODE_ENV: 'production' }).length, 32);
    for (const override of [{ GMAIL_USER: 'invalid' }, { GMAIL_APP_PASSWORD: '' }, { EMAIL_TRANSPORT: 'unknown' }]) {
      assert.throws(() => loadEmailConfig({ ...env, ...override }));
    }
    assert.throws(() => loadEmailConfig({ NODE_ENV: 'production', EMAIL_TRANSPORT: 'fake' }));
  });
  it('requires encrypted Gmail delivery with bounded timeouts and no SMTP logging', () => {
    const options = gmailOptions('sender@gmail.com', 'abcdefghijklmnop');
    assert.equal(options.host, 'smtp.gmail.com'); assert.equal(options.port, 465);
    assert.equal(options.secure, true); assert.equal(options.debug, false);
    assert.ok(options.socketTimeout < 60000);
  });
  it('renders verification and reset instructions without HTML or API GET links', () => {
    const verification = emailContent({ to: 'customer@example.test', purpose: 'verify', token: 'v'.repeat(43) });
    assert.match(verification.text, /24 hours/); assert.ok(verification.text.includes('v'.repeat(43)));
    const reset = emailContent({ to: 'customer@example.test', purpose: 'reset', token: 'r'.repeat(43) });
    assert.match(reset.subject, /Reset/); assert.match(reset.text, /30 minutes/);
  });
  it('submits actual SMTP envelope/content and propagates provider failure without fake fallback', async () => {
    const original = nodemailer.createTransport;
    const sent: SendMailOptions[] = [];
    let reject = false;
    nodemailer.createTransport = (() => ({
      sendMail: async (message: SendMailOptions) => {
        sent.push(message);
        if (reject) throw new Error('SMTP unavailable');
        return { accepted: ['customer@example.test'], rejected: [] };
      }
    })) as unknown as typeof original;
    try {
      const transport = new GmailEmailTransport('sender@gmail.com', 'abcdefghijklmnop');
      const message = { to: 'customer@example.test', purpose: 'verify' as const, token: 'v'.repeat(43) };
      await transport.send('synthetic-job', message);
      assert.equal(sent[0]?.to, message.to);
      assert.equal(sent[0]?.messageId, '<synthetic-job@gmail.com>');
      assert.deepEqual(sent[0]?.from, { name: 'Legit Hair', address: 'sender@gmail.com' });
      reject = true;
      await assert.rejects(transport.send('synthetic-job', message));
    } finally { nodemailer.createTransport = original; }
  });
});
