import { strict as assert } from 'node:assert';
import { assertDatabaseVersion } from '../../src/db/database.js';
describe('database engine boundaries', () => {
  it('rejects MariaDB and other MySQL versions in the MySQL verification path', () => {
    assert.doesNotThrow(() => assertDatabaseVersion('8.4.8', 'mysql'));
    for (const version of ['10.4.32-MariaDB', '8.4.8-MariaDB', '8.0.40', '9.0.0', 'undefined']) {
      assert.throws(() => assertDatabaseVersion(version, 'mysql'));
    }
  });
  it('requires the supported XAMPP MariaDB series when MariaDB is selected', () => {
    assert.doesNotThrow(() => assertDatabaseVersion('10.4.32-MariaDB', 'mariadb'));
    for (const version of ['8.4.8', '10.3.39-MariaDB', '10.4.32', 'undefined']) {
      assert.throws(() => assertDatabaseVersion(version, 'mariadb'));
    }
  });
});
