import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractGoogleVerificationCode,
  resolvePublicSiteUrl,
} from './site-url';

test('resolvePublicSiteUrl prefers explicit APP_URL and strips trailing slashes', () => {
  assert.equal(
    resolvePublicSiteUrl({
      APP_URL: 'https://ilham-gpt.vercel.app/',
      VERCEL_PROJECT_PRODUCTION_URL: 'other.vercel.app',
    }),
    'https://ilham-gpt.vercel.app'
  );
});

test('resolvePublicSiteUrl ignores MY_APP_URL placeholder and falls back to Vercel production URL', () => {
  assert.equal(
    resolvePublicSiteUrl({
      APP_URL: 'MY_APP_URL',
      VERCEL_PROJECT_PRODUCTION_URL: 'ilham-gpt.vercel.app',
    }),
    'https://ilham-gpt.vercel.app'
  );
});

test('resolvePublicSiteUrl falls back cleanly to localhost when no host env is set', () => {
  assert.equal(resolvePublicSiteUrl({}), 'http://localhost:3000');
});

test('extractGoogleVerificationCode handles both raw tokens and full HTML meta tags', () => {
  assert.equal(extractGoogleVerificationCode('  abc123XYZ_token  '), 'abc123XYZ_token');
  assert.equal(
    extractGoogleVerificationCode(
      '<meta name="google-site-verification" content="xyz987_verified" />'
    ),
    'xyz987_verified'
  );
  assert.equal(extractGoogleVerificationCode('   '), null);
  assert.equal(extractGoogleVerificationCode(undefined), null);
});
