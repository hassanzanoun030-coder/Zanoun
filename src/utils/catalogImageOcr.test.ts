import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogImageTextMatches, normalizeCatalogSearchText } from './catalogImageOcr';

test('normalizes Arabic diacritics and common letter variants', () => {
  assert.equal(normalizeCatalogSearchText('مِلَفّ'), 'ملف');
  assert.equal(normalizeCatalogSearchText('فاتورة'), 'فاتوره');
});

test('matches case-insensitive words, phrases, and single characters from OCR text', () => {
  assert.equal(catalogImageTextMatches('ZANOUN Leather Box', 'zanoun'), true);
  assert.equal(catalogImageTextMatches('فاتورة ضريبية', 'فاتوره ضريبيه'), true);
  assert.equal(catalogImageTextMatches('SKU ZXQ-145', '145'), true);
  assert.equal(catalogImageTextMatches('SKU ZXQ-145', 'Q'), true);
});

test('tolerates a small OCR spelling error without matching unrelated words', () => {
  assert.equal(catalogImageTextMatches('Zanoun Leather Goods', 'leathor'), true);
  assert.equal(catalogImageTextMatches('Zanoun Leather Goods', 'ceramic'), false);
});
