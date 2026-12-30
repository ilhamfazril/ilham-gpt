import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCleanInstagramUrl,
  buildCleanTikTokUrl,
  buildWhatsAppHref,
  extractInstagramHandle,
  extractTikTokHandle,
  normalizeExternalUrl,
  PLATFORM_INFO,
} from './platform-info';

test('normalizeExternalUrl adds https scheme cleanly when missing', () => {
  assert.equal(normalizeExternalUrl('www.ilhamfazril.my.id/'), 'https://www.ilhamfazril.my.id/');
  assert.equal(normalizeExternalUrl('https://ilhamfazril.my.id'), 'https://ilhamfazril.my.id');
  assert.equal(normalizeExternalUrl(''), '#');
});

test('buildWhatsAppHref converts Indonesian formatted phone numbers to wa.me links', () => {
  assert.equal(buildWhatsAppHref('+62-896-0242-1065'), 'https://wa.me/6289602421065');
  assert.equal(buildWhatsAppHref('0896-0242-1065'), 'https://wa.me/6289602421065');
});

test('Instagram helpers strip tracking parameters and format clean handle + URL', () => {
  const raw = 'https://www.instagram.com/itzz.hamzzz?evlk=MWZqYzUwYng4ODUyMg==';
  assert.equal(extractInstagramHandle(raw), '@itzz.hamzzz');
  assert.equal(buildCleanInstagramUrl(raw), 'https://www.instagram.com/itzz.hamzzz');
});

test('TikTok helpers format clean handle + profile URL', () => {
  assert.equal(extractTikTokHandle('@ilham.dev'), '@ilham.dev');
  assert.equal(extractTikTokHandle('https://www.tiktok.com/@ilham.dev?lang=id'), '@ilham.dev');
  assert.equal(buildCleanTikTokUrl('@ilham.dev'), 'https://www.tiktok.com/@ilham.dev');
});

test('PLATFORM_INFO exposes required v1.0 release and creator details', () => {
  assert.equal(PLATFORM_INFO.version, '1.0');
  assert.equal(PLATFORM_INFO.creatorName, 'Ilham Fazril');
  assert.equal(PLATFORM_INFO.releaseDate, '06 Desember 2026');
  assert.equal(PLATFORM_INFO.portfolioUrl, 'https://www.ilhamfazril.my.id/');
  assert.equal(PLATFORM_INFO.whatsappUrl, 'https://wa.me/6289602421065');
  assert.equal(PLATFORM_INFO.instagramUrl, 'https://www.instagram.com/itzz.hamzzz');
  assert.equal(PLATFORM_INFO.tiktokHandle, '@ilham.dev');
  assert.equal(PLATFORM_INFO.tiktokUrl, 'https://www.tiktok.com/@ilham.dev');
});
