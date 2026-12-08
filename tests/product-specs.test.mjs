import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readProductSpecs} from '../app/lib/product-specs.ts';

const field = (type, value) => ({type, value});
const weight = (value, unit) => field('weight', JSON.stringify({value, unit}));
const materials = (list) => field('list.single_line_text_field', JSON.stringify(list));
const rating = (value) => field('single_line_text_field', value);
const chartFields = [
  {key: 'title', ...rating('Jacket sizing')},
  {key: 'measurement_label', ...rating('Chest (cm)')},
  {key: 'sizes', ...materials([' S ', 'M'])},
  {key: 'measurements_cm', ...field('list.number_decimal', '["92.5","100"]')},
];
const chart = (fields = chartFields) => ({type: 'metaobject_reference', reference: {__typename: 'Metaobject', fields}});

test('all rows appear in theme order with readable values', () => {
  assert.deepEqual(readProductSpecs({weight: weight(420, 'g'), waterproofRating: rating(' 10 000 mm '), materials: materials([' Nylon ', ' ', 'Polyester'])}).rows, [
    {label: 'Weight', value: '420 g'},
    {label: 'Waterproof rating', value: '10 000 mm'},
    {label: 'Materials', value: ['Nylon', 'Polyester']},
  ]);
});
test('missing specifications produce no section content', () => {
  assert.deepEqual(readProductSpecs({}), {rows: [], chart: null});
  assert.deepEqual(readProductSpecs({weight: null, waterproofRating: null, materials: null, sizeChart: null}), {rows: [], chart: null});
});
test('weights retain units and use at most two decimal places', () => {
  for (const [amount, unit, expected] of [[1.6,'kg','1.6 kg'],[420,'GRAMS','420 g'],[1.234,'kg','1.23 kg'],[2,'POUNDS','2 lb'],[3,'oz','3 oz'],[0,'g','0 g']]) {
    assert.deepEqual(readProductSpecs({weight: weight(amount, unit)}).rows, [{label:'Weight',value:expected}]);
  }
});
test('bad weights are hidden rather than exposing raw JSON', () => {
  for (const value of [null, '', '{', '[]', '{"value":"abc","unit":"g"}', '{"value":null,"unit":"g"}', '{"value":-1,"unit":"g"}', '{"value":5,"unit":"x"}', '{"value":5,"unit":"toString"}', '{"value":true,"unit":"g"}']) {
    assert.deepEqual(readProductSpecs({weight: field('weight',value)}).rows, []);
  }
  assert.deepEqual(readProductSpecs({weight: field('single_line_text_field','420 g')}).rows, []);
});
test('rating type and blank values are checked', () => {
  for (const item of [rating('  '), rating(null), field('number_integer','10')]) assert.deepEqual(readProductSpecs({waterproofRating:item}).rows, []);
});
test('bad material values are skipped and malformed lists hidden', () => {
  for (const item of [materials([]), materials([' ',null,7]), field('list.single_line_text_field','{'), field('list.single_line_text_field','"Nylon"'), field('single_line_text_field','Nylon')]) assert.deepEqual(readProductSpecs({materials:item}).rows, []);
  assert.deepEqual(readProductSpecs({materials: materials(['Nylon',3,null,' Cotton '])}).rows,[{label:'Materials',value:['Nylon','Cotton']}]);
});
test('a missing row does not hide another valid row', () => {
  assert.deepEqual(readProductSpecs({weight:field('weight','bad'), waterproofRating:rating('Water resistant')}).rows,[{label:'Waterproof rating',value:'Water resistant'}]);
});
test('chart can render without specification rows', () => {
  assert.deepEqual(readProductSpecs({sizeChart: chart()}), {rows:[], chart:{title:'Jacket sizing',measurementLabel:'Chest (cm)',entries:[{size:'S',measurement:'92.5'},{size:'M',measurement:'100'}]}});
});
test('unavailable or invalid size charts are hidden', () => {
  const alter = (key,value,type) => chart(chartFields.map((entry) => entry.key === key ? {...entry,value,type:type ?? entry.type} : entry));
  for (const item of [{type:'metaobject_reference',reference:null},{type:'single_line_text_field',reference:chart().reference},chart([]),alter('title',' '),alter('measurement_label',null),alter('sizes','["S"]'),alter('sizes','["S", " "]'),alter('sizes','invalid'),alter('measurements_cm','["0","100"]'),alter('measurements_cm','["90","abc"]'),alter('measurements_cm','["90","100"]','list.single_line_text_field')]) {
    assert.equal(readProductSpecs({sizeChart:item}).chart,null);
  }
});
