export function collectionNavigationSearch(search: string, currentSearch: string): string | null {
  const next = new URLSearchParams(search);
  next.delete('after');
  next.delete('before');
  const serialized = next.toString();
  if (serialized === new URLSearchParams(currentSearch).toString()) return null;
  return serialized ? `?${serialized}` : '';
}

export function unrepresentedFilterParams(
  active: URLSearchParams,
  rendered: URLSearchParams,
  priceVisible: boolean,
): URLSearchParams {
  const hidden = new URLSearchParams();
  for (const [name, value] of active) {
    if (priceVisible && (name === 'filter.v.price.gte' || name === 'filter.v.price.lte')) continue;
    if (rendered.getAll(name).includes(value)) continue;
    hidden.append(name, value);
  }
  return hidden;
}
