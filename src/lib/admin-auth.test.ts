import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkPinRateLimit,
  clearFailedPinAttempts,
  deriveSessionSecretFromEnv,
  hashAdminPin,
  isAdminIdentity,
  issueAdminUnlockToken,
  parseAdminEmails,
  recordFailedPinAttempt,
  validatePinFormat,
  verifyAdminPinHash,
  verifyAdminUnlockToken,
  verifyConfiguredEnvPin,
} from './admin-auth';
import type { DecodedFirebaseIdToken } from './firebase-admin';

function makeDecoded(overrides: Partial<DecodedFirebaseIdToken>): DecodedFirebaseIdToken {
  return {
    uid: 'uid_admin',
    sub: 'uid_admin',
    aud: 'decisive-emitter-hds98',
    iss: 'https://securetoken.google.com/decisive-emitter-hds98',
    iat: 1000,
    exp: 9999999999,
    email: 'ilhamfazril042@gmail.com',
    emailVerified: true,
    signInProvider: 'google.com',
    ...overrides,
  };
}

test('isAdminIdentity strictly requires verified Google account in ADMIN_EMAILS', () => {
  assert.equal(isAdminIdentity(makeDecoded({}), ''), true);
  assert.equal(
    isAdminIdentity(makeDecoded({ email: 'ILHAMFAZRIL042@gmail.com' }), 'ilhamfazril042@gmail.com'),
    true
  );
  assert.equal(isAdminIdentity(makeDecoded({ emailVerified: false }), ''), false);
  assert.equal(isAdminIdentity(makeDecoded({ signInProvider: 'password' }), ''), false);
  assert.equal(isAdminIdentity(makeDecoded({ signInProvider: undefined }), ''), false);
  assert.equal(isAdminIdentity(makeDecoded({ email: 'other@gmail.com' }), ''), false);
  assert.equal(parseAdminEmails('a@b.com, C@D.COM').has('c@d.com'), true);
});

test('PIN validation, scrypt hash, and env PIN verification are timing-safe and reject weak PINs', () => {
  assert.equal(validatePinFormat('12345').ok, false);
  assert.equal(validatePinFormat('111111').ok, false);
  assert.equal(validatePinFormat('904821').ok, true);

  const hash = hashAdminPin('904821');
  assert.equal(verifyAdminPinHash('904821', hash), true);
  assert.equal(verifyAdminPinHash('904822', hash), false);

  assert.equal(verifyConfiguredEnvPin('rahasia-ilham-99', 'rahasia-ilham-99'), true);
  assert.equal(verifyConfiguredEnvPin('salah-pin', 'rahasia-ilham-99'), false);
  assert.equal(verifyConfiguredEnvPin('rahasia-ilham-99', ''), false);
});

test('issueAdminUnlockToken and verifyAdminUnlockToken enforce UID, email, signature, and expiry', () => {
  const now = 1_760_000_000_000;
  const secret = 'test-hmac-secret';
  const token = issueAdminUnlockToken('uid_admin', 'ilhamfazril042@gmail.com', {
    nowMs: now,
    secret,
  });

  assert.equal(
    verifyAdminUnlockToken(token, 'uid_admin', 'ilhamfazril042@gmail.com', {
      nowMs: now + 60_000,
      secret,
    }),
    true
  );

  // Wrong UID rejected
  assert.equal(
    verifyAdminUnlockToken(token, 'uid_other', 'ilhamfazril042@gmail.com', {
      nowMs: now + 60_000,
      secret,
    }),
    false
  );

  // Tampered signature rejected
  assert.equal(
    verifyAdminUnlockToken(`${token}tampered`, 'uid_admin', 'ilhamfazril042@gmail.com', {
      nowMs: now + 60_000,
      secret,
    }),
    false
  );

  // Expired token rejected
  assert.equal(
    verifyAdminUnlockToken(token, 'uid_admin', 'ilhamfazril042@gmail.com', {
      nowMs: now + 5 * 60 * 60 * 1000,
      secret,
    }),
    false
  );
});

test('checkPinRateLimit locks out after 5 failed attempts and clears on success', () => {
  const key = 'test_rate_limit_key';
  const now = 1_760_000_000_000;
  clearFailedPinAttempts(key);

  for (let i = 0; i < 4; i++) {
    const remaining = recordFailedPinAttempt(key, now);
    assert.equal(remaining > 0, true);
    assert.equal(checkPinRateLimit(key, now).allowed, true);
  }

  assert.equal(recordFailedPinAttempt(key, now), 0);
  const blocked = checkPinRateLimit(key, now + 5000);
  assert.equal(blocked.allowed, false);

  clearFailedPinAttempts(key);
  assert.equal(checkPinRateLimit(key, now + 5000).allowed, true);
});

test('deriveSessionSecretFromEnv produces identical signing secret across serverless instances when private env vars are configured', () => {
  const secretInstanceA = deriveSessionSecretFromEnv({
    ADMIN_PIN: 'pin-rahasia-ilham',
    DATABASE_URL: 'postgres://user:pass@host/db',
  });
  const secretInstanceB = deriveSessionSecretFromEnv({
    ADMIN_PIN: 'pin-rahasia-ilham',
    DATABASE_URL: 'postgres://user:pass@host/db',
  });

  assert.ok(secretInstanceA);
  assert.equal(secretInstanceA, secretInstanceB);

  const token = issueAdminUnlockToken('uid_admin', 'ilhamfazril042@gmail.com', {
    secret: secretInstanceA!,
  });
  assert.equal(
    verifyAdminUnlockToken(token, 'uid_admin', 'ilhamfazril042@gmail.com', {
      secret: secretInstanceB!,
    }),
    true
  );

  assert.equal(deriveSessionSecretFromEnv({}), null);
});
