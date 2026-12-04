import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRecordingDuration,
  isAudioFileLike,
  normalizeTranscriptOutput,
  pickBestAudioRecorderMimeType,
  prepareTextForTts,
} from './audio-utils';

test('pickBestAudioRecorderMimeType selects first supported codec and falls back cleanly', () => {
  assert.equal(
    pickBestAudioRecorderMimeType((m) => m === 'audio/mp4' || m === 'audio/ogg'),
    'audio/mp4'
  );
  assert.equal(pickBestAudioRecorderMimeType(() => false), '');
});

test('isAudioFileLike detects audio by mime type or extension', () => {
  assert.equal(isAudioFileLike({ name: 'voice_note.m4a', type: '' }), true);
  assert.equal(isAudioFileLike({ name: 'rekaman', type: 'audio/webm' }), true);
  assert.equal(isAudioFileLike({ name: 'foto.jpg', type: 'image/jpeg' }), false);
});

test('formatRecordingDuration formats mm:ss accurately', () => {
  assert.equal(formatRecordingDuration(0), '0:00');
  assert.equal(formatRecordingDuration(9), '0:09');
  assert.equal(formatRecordingDuration(75), '1:15');
});

test('normalizeTranscriptOutput strips quotes/fences and detects silent markers', () => {
  assert.deepEqual(normalizeTranscriptOutput('"Halo, siapa nama pengembang IlhamGPT?"'), {
    text: 'Halo, siapa nama pengembang IlhamGPT?',
    audible: true,
  });
  assert.deepEqual(normalizeTranscriptOutput('[TIDAK_TERDENGAR]'), {
    text: '',
    audible: false,
  });
});

test('prepareTextForTts strips markdown/URLs and caps cleanly at sentence boundaries', () => {
  const input =
    '# Judul\nSilakan cek https://ilhamfazril.my.id untuk **detail lengkap**. Ini kalimat kedua. ' +
    'Kata tambahan '.repeat(120);
  const prepared = prepareTextForTts(input, 220);
  assert.equal(prepared.includes('#'), false);
  assert.equal(prepared.includes('https://'), false);
  assert.equal(prepared.length <= 225, true);
});
