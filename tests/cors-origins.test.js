import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCorsOrigins } from '../src/config/cors-origins.js';

test('normalizes frontend URLs with paths and trailing slashes to exact origins', () => {
  assert.equal(
    normalizeCorsOrigins('https://global-gold-market.pages.dev/home.html, https://admin.example.com/login/'),
    'https://global-gold-market.pages.dev,https://admin.example.com'
  );
});

test('removes duplicate origins after normalization', () => {
  assert.equal(
    normalizeCorsOrigins('https://example.com/path,https://example.com/another'),
    'https://example.com'
  );
});

test('ignores empty comma-separated entries', () => {
  assert.equal(normalizeCorsOrigins(' , https://example.com, '), 'https://example.com');
});

test('rejects non-HTTP protocols and credential-bearing URLs', () => {
  assert.throws(() => normalizeCorsOrigins('ftp://example.com'), /HTTP\(S\)/);
  assert.throws(() => normalizeCorsOrigins('https://user:pass@example.com'), /credentials/);
});

test('rejects malformed or relative URLs', () => {
  assert.throws(() => normalizeCorsOrigins('/home.html'), /valid absolute HTTP\(S\) URLs/);
  assert.throws(() => normalizeCorsOrigins('not-a-url'), /valid absolute HTTP\(S\) URLs/);
});
