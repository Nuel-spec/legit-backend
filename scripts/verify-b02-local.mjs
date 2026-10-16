import 'dotenv/config';
import { spawn, spawnSync } from 'node:child_process';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const { fetch } = globalThis;
const reserve = createServer(); reserve.listen(0, '127.0.0.1');
await new Promise(resolve => reserve.once('listening', resolve));
const port = reserve.address().port;
await new Promise(resolve => reserve.close(resolve));
const server = spawn(process.execPath, ['dist/server.js'], { env: { ...process.env, PORT: String(port) }, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
let logs = ''; server.stdout.on('data', chunk => { logs += chunk; }); server.stderr.on('data', chunk => { logs += chunk; });
const report = { database: 'local XAMPP MariaDB 10.4', transport: 'fake filesystem mailbox', checks: [] };
const base = `http://127.0.0.1:${port}`;
const call = async (path, expected, body, token) => {
  const response = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { ...(body ? {'Content-Type':'application/json'} : {}), ...(token ? {Authorization:`Bearer ${token}`} : {}) }, ...(body ? {body:JSON.stringify(body)} : {}) });
  assert.equal(response.status, expected); report.checks.push({path,status:response.status,passed:true});
  return response.status === 204 ? null : response.json();
};
try {
  let available = false;
  for (let attempt=0; attempt<100; attempt++) {
    try { const response=await fetch(`${base}/health`); if(response.ok) {available=true;break;} } catch { /* wait for process startup */ }
    await delay(100);
  }
  assert.ok(available,'HTTP server started');
  await call('/health',200); await call('/ready',200);
  const email=`b02.smoke.${Date.now()}@example.test`, password='Synthetic smoke password 123!';
  await call('/api/v1/auth/register',201,{email,password,name:'Synthetic Local Smoke'});
  const worker=spawnSync(process.execPath,['dist/email/cli.js'],{encoding:'utf8',windowsHide:true});
  assert.equal(worker.status,0,'fake worker exit');
  const mail=readdirSync('.local/mail').map(file=>JSON.parse(readFileSync(`.local/mail/${file}`,'utf8'))).find(mail=>mail.to===email);
  assert.ok(mail,'fake verification mail delivered'); report.checks.push({name:'filesystem fake email delivery',passed:true});
  await call('/api/v1/auth/verify-email',204,{token:mail.token});
  const login=await call('/api/v1/auth/login',200,{email,password});
  await call('/api/v1/me',200,null,login.data.accessToken);
  await call('/api/v1/auth/logout',204,{},login.data.accessToken);
  await call('/api/v1/me',401,null,login.data.accessToken);
  assert.ok(logs.includes('Database connected successfully'));
  for(const secret of [password,mail.token,login.data.accessToken,login.data.refreshToken,email]) assert.ok(!logs.includes(secret));
  report.checks.push({name:'actual-process startup success and secret-free logs',passed:true});
  report.retainedFixture='One synthetic b02.smoke.<timestamp>@example.test account and private fake-mail JSON retained in local development only.';
  writeFileSync('docs/milestones/evidence/B02/local-smoke.json',JSON.stringify(report,null,2)+'\n');
  process.stdout.write(`MariaDB actual-process/fake-mail smoke: ${report.checks.length} checks passed.\n`);
} finally { server.kill(); }
