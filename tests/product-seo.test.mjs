import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getProductSeo } from '../app/lib/product-seo.ts';

const product = { title: 'Trail jacket', description: 'A lightweight jacket.' };

test('merchant SEO fields take priority', () => {
  assert.deepEqual(getProductSeo({ ...product, seo: { title: 'Waterproof jacket', description: 'Shop trail jackets.' } }, 'Trailhead'), { title: 'Waterproof jacket', description: 'Shop trail jackets.' });
});
test('missing SEO object falls back to the product', () => {
  assert.deepEqual(getProductSeo(product, 'Trailhead'), product);
});
test('null SEO fields fall back independently', () => {
  assert.deepEqual(getProductSeo({ ...product, seo: { title: null, description: 'Merchant description' } }, 'Trailhead'), { title: product.title, description: 'Merchant description' });
});
test('empty SEO description does not override the product description', () => {
  assert.deepEqual(getProductSeo({ ...product, seo: { title: ' Custom title ', description: '  ' } }, 'Trailhead'), { title: 'Custom title', description: product.description });
});
test('whitespace SEO title falls back independently', () => {
  assert.deepEqual(getProductSeo({ ...product, seo: { title: '  ', description: ' Custom description ' } }, 'Trailhead'), { title: product.title, description: 'Custom description' });
});
test('unavailable loader product gives safe metadata', () => {
  assert.deepEqual(getProductSeo(undefined, 'Trailhead'), { title: 'Product · Trailhead', description: '' });
});
test('missing description does not invent product data', () => {
  assert.deepEqual(getProductSeo({ title: 'Boots', description: null, seo: null }, 'Trailhead'), { title: 'Boots', description: '' });
});
