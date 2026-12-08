export type SpecField = {type: string; value: string | null};
type ChartReference = {__typename?: string; fields?: readonly (SpecField & {key: string})[] | null};
export type ProductSpecInput = {
  weight?: SpecField | null;
  waterproofRating?: SpecField | null;
  materials?: SpecField | null;
  sizeChart?: {type: string; reference?: ChartReference | null} | null;
};
export type SpecRow = {label: 'Weight' | 'Waterproof rating'; value: string} | {label: 'Materials'; value: string[]};
export type ProductSpecs = {rows: SpecRow[]; chart: {title: string; measurementLabel: string; entries: {size: string; measurement: string}[]} | null};

const units: Readonly<Record<string, string>> = {g: 'g', kg: 'kg', oz: 'oz', lb: 'lb', GRAMS: 'g', KILOGRAMS: 'kg', OUNCES: 'oz', POUNDS: 'lb'};

function decode(value: string | null | undefined): unknown {
  if (typeof value !== 'string') return null;
  try { return JSON.parse(value); } catch { return null; }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function number(value: unknown): number | null {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()))) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readWeight(field: SpecField | null | undefined): string {
  if (field?.type !== 'weight') return '';
  const parsed = decode(field.value);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return '';
  const {value, unit} = parsed as {value?: unknown; unit?: unknown};
  const amount = number(value);
  const abbreviation = typeof unit === 'string' && Object.hasOwn(units, unit) ? units[unit] : undefined;
  if (amount === null || amount < 0 || !abbreviation) return '';
  return `${new Intl.NumberFormat('en-US', {useGrouping: false, maximumFractionDigits: 2}).format(amount)} ${abbreviation}`;
}

function readChart(input: ProductSpecInput['sizeChart']): ProductSpecs['chart'] {
  if (input?.type !== 'metaobject_reference' || input.reference?.__typename !== 'Metaobject') return null;
  const fields = input.reference.fields ?? [];
  const field = (key: string) => fields.find((entry) => entry.key === key);
  const title = text(field('title')?.value);
  const measurementLabel = text(field('measurement_label')?.value);
  const sizeField = field('sizes');
  const measurementField = field('measurements_cm');
  if (!title || !measurementLabel || sizeField?.type !== 'list.single_line_text_field' || measurementField?.type !== 'list.number_decimal') return null;
  const sizes = decode(sizeField.value);
  const measurements = decode(measurementField.value);
  if (!Array.isArray(sizes) || !Array.isArray(measurements) || sizes.length === 0 || sizes.length !== measurements.length) return null;
  const entries: {size: string; measurement: string}[] = [];
  for (let i = 0; i < sizes.length; i++) {
    const size = text(sizes[i]);
    const amount = number(measurements[i]);
    if (!size || amount === null || amount <= 0) return null;
    entries.push({size, measurement: String(amount)});
  }
  return {title, measurementLabel, entries};
}

export function readProductSpecs(input: ProductSpecInput): ProductSpecs {
  const rows: SpecRow[] = [];
  const weight = readWeight(input.weight);
  if (weight) rows.push({label: 'Weight', value: weight});
  const rating = input.waterproofRating?.type === 'single_line_text_field' ? text(input.waterproofRating.value) : '';
  if (rating) rows.push({label: 'Waterproof rating', value: rating});
  const list = input.materials?.type === 'list.single_line_text_field' ? decode(input.materials.value) : null;
  const materials = Array.isArray(list) ? list.map(text).filter(Boolean) : [];
  if (materials.length) rows.push({label: 'Materials', value: materials});
  return {rows, chart: readChart(input.sizeChart)};
}
