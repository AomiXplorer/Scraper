import assert from 'node:assert/strict';
import { checkAdminCredentials } from '../lib/auth.ts';

// Isolated credentials; no deployment credentials are read or printed.
process.env.ADMIN_PASSWORD = 'local-test-password';
delete process.env.ADMIN_USERNAME;
assert.equal(checkAdminCredentials('admin', 'local-test-password'), true);
assert.equal(checkAdminCredentials(' ADMIN ', 'local-test-password'), true);
assert.equal(checkAdminCredentials('someone-else', 'local-test-password'), false);
assert.equal(checkAdminCredentials('admin', 'incorrect'), false);
assert.equal(checkAdminCredentials('', 'local-test-password'), false);
assert.equal(checkAdminCredentials('admin', ''), false);
process.env.ADMIN_USERNAME = 'Ren';
assert.equal(checkAdminCredentials('ren', 'local-test-password'), true);
assert.equal(checkAdminCredentials('admin', 'local-test-password'), false);
assert.equal(checkAdminCredentials('ren', 'LOCAL-TEST-PASSWORD'), false);
console.log('admin credential checks passed: username required, password verified, configurable username, case-sensitive password');
