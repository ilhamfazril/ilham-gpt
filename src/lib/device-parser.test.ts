import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCountryTimezoneLocation,
  formatTimezoneLabel,
  isBotUserAgent,
  isValidDeviceId,
  parseUserAgentSummary,
  sanitizeGeoLabel,
  sanitizeTimezoneName,
} from './device-parser';

test('isValidDeviceId accepts UUID/random IDs and rejects malformed strings', () => {
  assert.equal(isValidDeviceId('dev_9f8c2a1b4e5d6a7c'), true);
  assert.equal(isValidDeviceId('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isValidDeviceId('short'), false);
  assert.equal(isValidDeviceId('../etc/passwd'), false);
  assert.equal(isValidDeviceId(''), false);
  assert.equal(isValidDeviceId(null), false);
});

test('isBotUserAgent detects headless crawlers and automated browsers while allowing human UAs', () => {
  assert.equal(
    isBotUserAgent(
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'
    ),
    true
  );
  assert.equal(isBotUserAgent('Googlebot/2.1 (+http://www.google.com/bot.html)'), true);
  assert.equal(
    isBotUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
      true
    ),
    true
  );
  assert.equal(
    isBotUserAgent(
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
      false
    ),
    false
  );
});

test('country and timezone formatters produce Indonesia · WIB/WITA/WIT cleanly', () => {
  assert.equal(sanitizeTimezoneName('Asia/Jakarta'), 'Asia/Jakarta');
  assert.equal(sanitizeTimezoneName('Asia/Jakarta<script>'), null);
  assert.equal(formatTimezoneLabel('Asia/Jakarta'), 'WIB');
  assert.equal(formatTimezoneLabel('Asia/Makassar'), 'WITA');
  assert.equal(formatTimezoneLabel('Asia/Jayapura'), 'WIT');
  assert.equal(buildCountryTimezoneLocation('ID', 'Asia/Jakarta'), 'Indonesia · WIB');
  assert.equal(buildCountryTimezoneLocation('ID', 'Asia/Makassar'), 'Indonesia · WITA');
  assert.equal(buildCountryTimezoneLocation('SG', null), 'Singapura');
  assert.equal(buildCountryTimezoneLocation(null, 'Asia/Jakarta'), 'WIB');
});

test('parseUserAgentSummary classifies Android mobile, iPhone, iPad, and Windows desktop accurately', () => {
  const androidMobile = parseUserAgentSummary(
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
  );
  assert.equal(androidMobile.deviceType, 'Mobile');
  assert.equal(androidMobile.osName, 'Android');
  assert.equal(androidMobile.browserName, 'Chrome');
  assert.equal(androidMobile.deviceLabel, 'HP Android · Chrome');

  const iphone = parseUserAgentSummary(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  );
  assert.equal(iphone.deviceType, 'Mobile');
  assert.equal(iphone.osName, 'iOS');
  assert.equal(iphone.browserName, 'Safari');
  assert.equal(iphone.deviceLabel, 'iPhone · Safari');

  const ipad = parseUserAgentSummary(
    'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1'
  );
  assert.equal(ipad.deviceType, 'Tablet');
  assert.equal(ipad.osName, 'iPadOS');
  assert.equal(ipad.browserName, 'Chrome');

  const winDesktop = parseUserAgentSummary(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
  );
  assert.equal(winDesktop.deviceType, 'Desktop');
  assert.equal(winDesktop.osName, 'Windows');
  assert.equal(winDesktop.browserName, 'Edge');
});

test('sanitizeGeoLabel decodes Vercel city headers safely and strips unsafe symbols', () => {
  assert.equal(sanitizeGeoLabel('Jakarta%20Selatan'), 'Jakarta Selatan');
  assert.equal(sanitizeGeoLabel('<script>Bandung</script>'), 'scriptBandungscript');
  assert.equal(sanitizeGeoLabel('   '), null);
});
