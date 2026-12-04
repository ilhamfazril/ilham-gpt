import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeScaledDimensions,
  isImageFileLike,
  MAX_STORED_THUMBNAIL_DATAURL_CHARS,
  parseAttachmentPayloadJson,
  serializeAttachmentForDb,
} from './image-utils';

test('computeScaledDimensions scales down preserving aspect ratio without upscaling small images', () => {
  assert.deepEqual(computeScaledDimensions(4000, 3000, 1600), { width: 1600, height: 1200 });
  assert.deepEqual(computeScaledDimensions(1080, 1920, 640), { width: 360, height: 640 });
  assert.deepEqual(computeScaledDimensions(800, 600, 1600), { width: 800, height: 600 });
});

test('isImageFileLike detects images by mime type or extension', () => {
  assert.equal(isImageFileLike({ name: '1000254461.jpg', type: '' }), true);
  assert.equal(isImageFileLike({ name: 'photo', type: 'image/webp' }), true);
  assert.equal(isImageFileLike({ name: 'laporan.pdf', type: 'application/pdf' }), false);
});

test('serializeAttachmentForDb and parseAttachmentPayloadJson round-trip compact image thumbnails and drop oversized payloads safely', () => {
  const compactImg = `data:image/webp;base64,${'A'.repeat(20_000)}`;
  const rawJson = serializeAttachmentForDb({
    name: '1000254461.jpg',
    mimeType: 'image/webp',
    dataUrl: compactImg,
  });
  assert.ok(rawJson);

  const parsed = parseAttachmentPayloadJson(rawJson);
  assert.deepEqual(parsed, {
    name: '1000254461.jpg',
    mimeType: 'image/webp',
    dataUrl: compactImg,
  });

  const oversized = `data:image/jpeg;base64,${'B'.repeat(MAX_STORED_THUMBNAIL_DATAURL_CHARS + 500)}`;
  const strippedJson = serializeAttachmentForDb({
    name: 'huge.jpg',
    mimeType: 'image/jpeg',
    dataUrl: oversized,
  });
  const strippedParsed = parseAttachmentPayloadJson(strippedJson);
  assert.equal(strippedParsed?.name, 'huge.jpg');
  assert.equal(strippedParsed?.dataUrl, undefined);
});
