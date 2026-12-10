import {test} from 'node:test';
import assert from 'node:assert/strict';
import {shopifyImageAtWidth,shopifySrcSet} from '../app/lib/responsive-image.ts';
const src='https://cdn.shopify.com/s/files/1/0001/files/jacket.jpg?v=12';
test('resize preserves version',()=>{const url=new URL(shopifyImageAtWidth(src,480));assert.equal(url.searchParams.get('v'),'12');assert.equal(url.searchParams.get('width'),'480');});
test('responsive candidates sorted and unique',()=>{const set=shopifySrcSet(src,[768,480,768]);assert.equal(set.split(', ').length,2);assert.match(set,/480w, .*768w$/);});
test('unsupported hosts unchanged',()=>{const url='https://example.com/a.jpg';assert.equal(shopifyImageAtWidth(url,480),url);assert.equal(shopifySrcSet(url,[480]),undefined);});
test('existing transformations retained',()=>assert.equal(shopifySrcSet(src+'&height=20',[480]),undefined));
test('invalid widths not used',()=>assert.equal(shopifySrcSet(src,[0,-1,6000]),undefined));
