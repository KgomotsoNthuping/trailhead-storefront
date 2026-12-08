import {readProductSpecs, type ProductSpecInput} from '~/lib/product-specs';

export function ProductSpecs({product}: {product: ProductSpecInput}) {
  const {rows, chart} = readProductSpecs(product);
  if (!rows.length && !chart) return null;

  return (
    <section aria-label="Specifications" className="border-border border-t pt-5" data-testid="product-specs">
      <h2 className="text-on-surface mb-4 text-lg font-medium">Specifications</h2>
      {rows.length > 0 && (
        <dl className="divide-border divide-y text-sm">
          {rows.map((row) => (
            <div key={row.label} className="grid grid-cols-2 gap-4 py-3">
              <dt className="text-on-surface font-medium">{row.label}</dt>
              <dd className="text-on-surface-secondary">
                {Array.isArray(row.value) ? (
                  <ul className="list-disc space-y-1 pl-4">
                    {row.value.map((material, index) => <li key={`${index}-${material}`}>{material}</li>)}
                  </ul>
                ) : row.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {chart && (
        <div className="mt-5">
          <h3 className="text-on-surface mb-3 font-medium">Size chart</h3>
          <div role="region" aria-label={`Size chart: ${chart.title}`} tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="text-on-surface-secondary pb-2 text-left">{chart.title}</caption>
              <thead><tr className="border-border border-b"><th scope="col" className="p-2">Size</th><th scope="col" className="p-2">{chart.measurementLabel}</th></tr></thead>
              <tbody>
                {chart.entries.map((entry, index) => (
                  <tr key={`${index}-${entry.size}`} className="border-border border-b">
                    <th scope="row" className="p-2 font-medium">{entry.size}</th><td className="p-2">{entry.measurement}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
