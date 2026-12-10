import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectionNavigationSearch, unrepresentedFilterParams} from '../app/lib/collection-filter-state.ts';

const params = (entries) => new URLSearchParams(entries);
const ratingKey = 'filter.p.m.custom.waterproof_rating';
const typeKey = 'filter.p.product_type';
const minKey = 'filter.v.price.gte';
const maxKey = 'filter.v.price.lte';

test('filter navigation preserves combined metafield, type, price and sort parameters', () => {
  const source = params([[ratingKey, 'fixture A'], [typeKey, 'Jackets'], [minKey, '100'], [maxKey, '900'], ['sort_by', 'price-ascending']]);
  const result = collectionNavigationSearch(source.toString(), '');
  assert.deepEqual([...params(result)], [...source]);
});
test('navigation resets pagination cursors', () => {
  const next = params([[ratingKey, 'fixture B'], ['after', 'abc'], ['before', 'xyz']]);
  assert.deepEqual([...params(collectionNavigationSearch(next.toString(), ''))], [[ratingKey, 'fixture B']]);
});
test('same search does not add a duplicate history entry', () => {
  assert.equal(collectionNavigationSearch('?filter.p.product_type=Jackets', 'filter.p.product_type=Jackets'), null);
});
test('clearing filters navigates to the unfiltered collection', () => {
  assert.equal(collectionNavigationSearch('', `${ratingKey}=fixture+A`), '');
});
test('multiple values and arbitrary merchant-defined text survive URL encoding', () => {
  const source = params([[ratingKey, 'fixture / & A'], [ratingKey, 'fixture B + C']]);
  assert.deepEqual(params(collectionNavigationSearch(source.toString(), '')).getAll(ratingKey), ['fixture / & A', 'fixture B + C']);
});
test('active values already rendered as controls are not duplicated', () => {
  const active = params([[ratingKey, 'fixture A'], [typeKey, 'Jackets'], [minKey, '100'], [maxKey, '900']]);
  const rendered = params([[ratingKey, 'fixture A'], [typeKey, 'Jackets']]);
  assert.deepEqual([...unrepresentedFilterParams(active, rendered, true)], []);
});
test('selected values missing from current facets remain in combined submissions', () => {
  const active = params([[ratingKey, 'fixture A'], [ratingKey, 'fixture B'], [typeKey, 'Jackets']]);
  const rendered = params([[ratingKey, 'fixture A']]);
  assert.deepEqual([...unrepresentedFilterParams(active, rendered, true)], [[ratingKey, 'fixture B'], [typeKey, 'Jackets']]);
});
test('an unavailable price facet preserves the selected range', () => {
  const active = params([[minKey, '0'], [maxKey, '900']]);
  assert.deepEqual([...unrepresentedFilterParams(active, params(), false)], [...active]);
});
