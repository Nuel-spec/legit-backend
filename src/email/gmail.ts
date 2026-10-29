import nodemailer from 'nodemailer';
import type { EmailMessage, EmailTransport } from './worker.js';
import { FakeEmailTransport } from './worker.js';
import { loadEmailConfig } from './config.js';

export function gmailOptions(user: string, pass: string) {
  return { host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    logger: false, debug: false, tls: { minVersion: 'TLSv1.2' as const } };
}
export function emailContent(message: EmailMessage) {
  if(message.purpose==='marketing')return {subject:message.subject,text:message.body+'\n\nUnsubscribe using the private token in your account preference workflow.'};
  if(message.purpose==='payout_update')return {subject:`${message.provider==='paystack_live'?'':'[TEST] '}Legit Hair payout update`,
    text:`Seller: ${message.sellerId}\nUpdate: ${message.event}\n${message.payoutId?`Payout: ${message.payoutId}\n`:''}View details through your authenticated seller account.`};
  if(message.purpose==='order_update')return {
    subject:`${message.provider==='paystack_live'?'':'[TEST] '}Legit Hair order update`,
    text:`Order: ${message.orderId}\nUpdate: ${message.event}\nView details using your authenticated order access.`
  };
  if(message.purpose==='receipt')return {
    subject:`${message.provider==='paystack_live'?'':'[TEST] '}Legit Hair payment receipt`,
    text:`Payment confirmed${message.provider==='fake'?' by the synthetic local adapter':message.provider==='paystack_test'?' in Paystack test mode':''}.\n`+
      `Order: ${message.orderId}\nReceipt: ${message.receiptId}\nReference: ${message.reference}\n`+
      `Total: NGN ${(BigInt(message.totalMinor)/100n).toString()}.${(BigInt(message.totalMinor)%100n).toString().padStart(2,'0')}\n`+
      'Your receipt is available through authenticated order tracking. No payment card or tracking secret is included in this email.'
  };
  const verify = message.purpose === 'verify';
  return {
    subject: verify ? 'Verify your Legit Hair email address' : 'Reset your Legit Hair password',
    text: `Your Legit Hair ${verify ? 'email verification' : 'password reset'} token is:\n\n${message.token}\n\n` +
      `Use this token in the ${verify ? 'email verification' : 'password reset'} form. ` +
      `It expires in ${verify ? '24 hours' : '30 minutes'} from the time you requested it and can only be used once.\n\n` +
      'If you did not request this, you can ignore this email.'
  };
}
export class GmailEmailTransport implements EmailTransport {
  private readonly client;
  constructor(readonly user: string, password: string) {
    this.client = nodemailer.createTransport(gmailOptions(user, password));
  }
  async verify() { await this.client.verify(); }
  async send(id: string, message: EmailMessage) {
    if(message.purpose==='marketing')throw new Error('Live marketing is not approved');
    const result = await this.client.sendMail({ from: { name: 'Legit Hair', address: this.user },
      to: message.to, messageId: `<${id}@${this.user.split('@')[1]}>`, ...emailContent(message),
      disableFileAccess: true, disableUrlAccess: true });
    if (!result.accepted.length || result.rejected.length) throw new Error('Email not accepted');
  }
}
export function createEmailTransport(env: NodeJS.ProcessEnv): EmailTransport {
  const config = loadEmailConfig(env);
  return config.transport === 'gmail' ? new GmailEmailTransport(config.user, config.password) : new FakeEmailTransport();
}
