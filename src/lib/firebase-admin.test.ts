import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyJwtWithJwks } from './firebase-admin';

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function createSignedToken(
  payload: Record<string, unknown>,
  privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'],
  kid = 'test-kid-1'
): string {
  const headerSeg = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const payloadSeg = base64UrlEncode(JSON.stringify(payload));
  const signature = sign('RSA-SHA256', Buffer.from(`${headerSeg}.${payloadSeg}`, 'utf8'), privateKey);
  return `${headerSeg}.${payloadSeg}.${base64UrlEncode(signature)}`;
}

test('verifyJwtWithJwks accepts valid RS256 Firebase ID token', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  const now = 1_760_000_000;

  const token = createSignedToken(
    {
      iss: 'https://securetoken.google.com/decisive-emitter-hds98',
      aud: 'decisive-emitter-hds98',
      sub: 'uid_abc123',
      iat: now - 30,
      exp: now + 3600,
      auth_time: now - 30,
      email: 'ilham@example.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
      name: 'Ilham',
    },
    privateKey
  );

  const decoded = await verifyJwtWithJwks(token, {
    projectId: 'decisive-emitter-hds98',
    nowSeconds: now,
    getKeyByKid: async (kid) => (kid === 'test-kid-1' ? { ...jwk, kid } : undefined),
  });

  assert.equal(decoded.uid, 'uid_abc123');
  assert.equal(decoded.email, 'ilham@example.com');
  assert.equal(decoded.emailVerified, true);
  assert.equal(decoded.signInProvider, 'google.com');
  assert.equal(decoded.name, 'Ilham');
});

test('verifyJwtWithJwks rejects expired tokens, wrong audience, and tampered signatures', async () => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const otherPair = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' });
  const now = 1_760_000_000;

  const expiredToken = createSignedToken(
    {
      iss: 'https://securetoken.google.com/decisive-emitter-hds98',
      aud: 'decisive-emitter-hds98',
      sub: 'uid_abc123',
      iat: now - 4000,
      exp: now - 120,
    },
    privateKey
  );

  await assert.rejects(
    verifyJwtWithJwks(expiredToken, {
      projectId: 'decisive-emitter-hds98',
      nowSeconds: now,
      getKeyByKid: async () => jwk,
    }),
    /kedaluwarsa/
  );

  const wrongAudToken = createSignedToken(
    {
      iss: 'https://securetoken.google.com/decisive-emitter-hds98',
      aud: 'other-project',
      sub: 'uid_abc123',
      iat: now - 30,
      exp: now + 3600,
    },
    privateKey
  );

  await assert.rejects(
    verifyJwtWithJwks(wrongAudToken, {
      projectId: 'decisive-emitter-hds98',
      nowSeconds: now,
      getKeyByKid: async () => jwk,
    }),
    /Audience/
  );

  const forgedToken = createSignedToken(
    {
      iss: 'https://securetoken.google.com/decisive-emitter-hds98',
      aud: 'decisive-emitter-hds98',
      sub: 'uid_abc123',
      iat: now - 30,
      exp: now + 3600,
    },
    otherPair.privateKey
  );

  await assert.rejects(
    verifyJwtWithJwks(forgedToken, {
      projectId: 'decisive-emitter-hds98',
      nowSeconds: now,
      getKeyByKid: async () => jwk,
    }),
    /Tanda tangan/
  );
});
