import test from 'node:test';
import assert from 'node:assert/strict';
import { validateExternalUrl } from './url-validator';

test('validateExternalUrl accepts valid public https and http URLs', () => {
  const res = validateExternalUrl('https://api.example.com/v1/sales.json');
  assert.equal(res.valid, true);
  assert.equal(res.normalizedUrl, 'https://api.example.com/v1/sales.json');
});

test('validateExternalUrl blocks localhost, private IPs, metadata endpoints, and unsafe schemes', () => {
  const blockedUrls = [
    '',
    'javascript:alert(1)',
    'file:///etc/passwd',
    'http://localhost:3000/api',
    'http://127.0.0.1/secret',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5/internal',
    'http://192.168.1.1/admin',
    'http://172.16.0.1/db',
    'https://user:pass@example.com/data',
    'http://service.internal/metrics',
  ];

  for (const url of blockedUrls) {
    const res = validateExternalUrl(url);
    assert.equal(res.valid, false, `Expected ${url} to be blocked`);
  }
});
