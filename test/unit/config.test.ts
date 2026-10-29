import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { loadConfig, loadTestDatabase } from '../../src/config.js';
import { createLogger } from '../../src/logger.js';
const valid = { DB_HOST: 'localhost', DB_NAME: 'legit_dev', DB_USER: 'app', DB_PASSWORD: 'synthetic-secret' };
describe('configuration and logging', () => {
  it('requires database configuration without exposing values', () => {
    assert.throws(() => loadConfig({ DB_PASSWORD: 'synthetic-secret' }), error => error instanceof Error && !error.message.includes('synthetic-secret'));
    assert.equal(loadConfig(valid).port, 4000);
  });
  it('rejects invalid ports and environments', () => {
    for (const overrides of [{ PORT: '0' }, { PORT: '1.5' }, { DB_PORT: '65536' }, { NODE_ENV: 'invalid' }]) assert.throws(() => loadConfig({ ...valid, ...overrides }));
  });
  it('requires a trusted CA for remote production MySQL',()=>{
    assert.throws(()=>loadConfig({...valid,NODE_ENV:'production',DB_HOST:'private-db.example.test'}));
    assert.throws(()=>loadConfig({...valid,NODE_ENV:'production',DB_HOST:'192.0.2.12',DB_SSL_CA:'/private/mysql-ca.pem'}));
    assert.equal(loadConfig({...valid,NODE_ENV:'production',DB_HOST:'private-db.example.test',DB_SSL_CA:'/private/mysql-ca.pem'}).db.tlsCaPath,'/private/mysql-ca.pem');
  });
  it('permits MariaDB only for explicit loopback development and keeps tests on MySQL', () => {
    assert.equal(loadConfig({ ...valid, DB_ENGINE: 'mariadb' }).db.engine, 'mariadb');
    for (const overrides of [{ NODE_ENV: 'production' }, { NODE_ENV: 'test' }, { DB_HOST: 'remote.example' }, { DB_ENGINE: 'invalid' }]) {
      assert.throws(() => loadConfig({ ...valid, DB_ENGINE: 'mariadb', ...overrides }));
    }
    assert.equal(loadTestDatabase({ TEST_DB_HOST: 'localhost', TEST_DB_NAME: 'legit_hair_b01_test',
      TEST_DB_USER: 'test', TEST_DB_PASSWORD: 'synthetic-secret', DB_ENGINE: 'mariadb' }).engine, 'mysql');
  });
  it('prevents test commands from using application or production schemas', () => {
    assert.throws(() => loadTestDatabase(valid));
    const test = { TEST_DB_HOST: 'localhost', TEST_DB_NAME: 'legit_hair_b01_test', TEST_DB_USER: 'test', TEST_DB_PASSWORD: 'synthetic-secret' };
    assert.equal(loadTestDatabase(test).database, 'legit_hair_b01_test');
    for (const overrides of [{ NODE_ENV: 'production' }, { TEST_DB_NAME: 'legit_live' }, { DB_NAME: test.TEST_DB_NAME }]) assert.throws(() => loadTestDatabase({ ...test, ...overrides }));
  });
  it('fails boot with a nonzero exit and safe output before listening', function () {
    this.timeout(40000);
    const env = { ...process.env, DOTENV_CONFIG_PATH: '__nonexistent__', DB_HOST: '', DB_PASSWORD: 'synthetic-secret' };
    const result = spawnSync(process.execPath, ['--import=tsx', 'src/server.ts'], { env, encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, 1); assert.match(result.stderr, /Startup failed/);
    assert.ok(!`${result.stdout}${result.stderr}`.includes('synthetic-secret'));
  });
  it('redacts known structured secret fields', () => {
    let output = '';
    const logger = createLogger('info', { write: chunk => { output += chunk; } });
    logger.info({ password: 'synthetic-secret', db: { password: 'synthetic-secret' }, req: { headers: { authorization: 'synthetic-secret' } } });
    assert.ok(!output.includes('synthetic-secret')); assert.match(output, /REDACTED/);
  });
});
