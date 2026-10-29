import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { AuthRepository, rows } from '../auth/repository.js';
import { unseal } from '../auth/crypto.js';

const messageSchema = z.union([
  z.object({to:z.email(),purpose:z.literal('marketing'),subject:z.string().min(1).max(150),body:z.string().min(1).max(2000),unsubscribeToken:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}),
  z.object({to:z.email(),purpose:z.literal('payout_update'),sellerId:z.uuid(),payoutId:z.uuid().optional(),event:z.string().max(40),provider:z.enum(['fake','paystack_test','paystack_live'])}),
  z.object({to:z.email(),purpose:z.literal('order_update'),orderId:z.uuid(),event:z.string().max(40),provider:z.enum(['fake','paystack_test','paystack_live'])}),
  z.object({ to:z.email(),purpose:z.enum(['verify','reset']),token:z.string() }),
  z.object({ to:z.email(),purpose:z.literal('receipt'),orderId:z.uuid(),receiptId:z.uuid(),reference:z.string(),
    totalMinor:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),provider:z.enum(['fake','paystack_test','paystack_live']) })
]);
export type EmailMessage = z.infer<typeof messageSchema>;
export interface EmailTransport { send(id: string, message: EmailMessage): Promise<void> }
export class FakeEmailTransport implements EmailTransport {
  constructor(readonly directory = '.local/mail') {}
  async send(id: string, message: EmailMessage) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    // Stable job ID makes retries idempotent. This is private local test delivery, never a live provider.
    await writeFile(join(this.directory, `${id}.json`), JSON.stringify({ id, ...message }), { mode: 0o600 });
  }
}
export class EmailWorker {
  constructor(readonly repository: AuthRepository, readonly key: Buffer, readonly transport: EmailTransport) {}
  async runOne() {
    const leaseId = randomUUID();
    const job = await this.repository.transaction(async db => {
      const entry = (await rows(db, `SELECT id,payload,attempts FROM email_jobs WHERE
        (status='pending' AND available_at<=NOW(6)) OR (status='processing' AND lease_until<=NOW(6))
        ORDER BY available_at,id LIMIT 1 FOR UPDATE`))[0];
      if (!entry) return undefined;
      if (Number(entry.attempts) >= 5) {
        await db.execute("UPDATE email_jobs SET status='dead',last_error='RETRIES_EXHAUSTED',lease_id=NULL,lease_until=NULL WHERE id=?", [entry.id]);
        return undefined;
      }
      await db.execute("UPDATE email_jobs SET status='processing',attempts=attempts+1,lease_until=DATE_ADD(NOW(6),INTERVAL 60 SECOND),lease_id=? WHERE id=?", [leaseId, entry.id]);
      await db.execute("INSERT INTO email_delivery_attempts(job_id,attempt,lease_id,status) VALUES (?,?,?,'attempted') ON DUPLICATE KEY UPDATE lease_id=VALUES(lease_id),status='attempted'",[entry.id,Number(entry.attempts)+1,leaseId]);
      return entry;
    });
    if (!job) return false;
    let accepted=false;
    try {
      await this.transport.send(job.id, messageSchema.parse(unseal(job.payload, this.key)));
      accepted=true;
      await this.repository.transaction(async db=>{
        await db.execute("UPDATE email_jobs SET status='sent',payload=NULL,lease_until=NULL,lease_id=NULL,last_error=NULL WHERE id=? AND lease_id=?", [job.id, leaseId]);
        await db.execute("UPDATE email_delivery_attempts SET status='transport_accepted' WHERE job_id=? AND attempt=? AND lease_id=?",[job.id,Number(job.attempts)+1,leaseId]);
      });
    } catch {
      await this.repository.pool.execute(`UPDATE email_jobs SET status=?,last_error='DELIVERY_FAILED',lease_until=NULL,lease_id=NULL,
        available_at=DATE_ADD(NOW(6),INTERVAL ? SECOND) WHERE id=? AND lease_id=?`, [Number(job.attempts) + 1 >= 5 ? 'dead' : 'pending', Math.min(3600, 30 * 2 ** Number(job.attempts)), job.id, leaseId]);
      await this.repository.pool.execute('UPDATE email_delivery_attempts SET status=? WHERE job_id=? AND attempt=? AND lease_id=?',[accepted?'outcome_unknown':'failed',job.id,Number(job.attempts)+1,leaseId]);
    }
    return true;
  }
}
