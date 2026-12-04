type Page<T> = { items: T[]; nextCursor: string | null };

/** The current deals endpoint has no customerId query. Read all pages before matching IDs. */
export async function loadCustomerDeals<T extends { deal: { customerId: string | null } }>(
  fetchPage: (cursor?: string) => Promise<Page<T>>,
  customerId: string,
): Promise<Page<T>> {
  const items = await loadAllCrmPages(fetchPage);
  return { items: items.filter((record) => !customerId || record.deal.customerId === customerId), nextCursor: null };
}

export async function loadAllCrmPages<T>(fetchPage: (cursor?: string) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  const seen = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
    if (cursor) {
      if (seen.has(cursor)) throw new Error("A paginação dos negócios se repetiu. Atualize e tente novamente.");
      seen.add(cursor);
    }
  } while (cursor);
  return items;
}

type SearchRecord = { deal: { title: string }; customer?: { displayName: string } | null; farm?: { name: string; municipality?: string | null; state?: string | null } | null; tags?: Array<{ name: string }> };
export function matchesDealSearch(record: SearchRecord, query: string, ownerName: string): boolean {
  const term = query.trim().toLocaleLowerCase("pt-BR");
  if (!term) return true;
  return [record.deal.title, record.customer?.displayName, record.farm?.name, record.farm?.municipality, record.farm?.state, ownerName, ...(record.tags ?? []).map((tag) => tag.name)].some((value) => value?.toLocaleLowerCase("pt-BR").includes(term));
}

export async function enrichCrmDealsForSearch<T extends { deal: { id: string; version: number; archivedAt?: string | null } }>(
  records: T[],
  getDetail: (id: string) => Promise<T>,
  cache: Map<string, T>,
): Promise<T[]> {
  const result = [...records];
  let position = 0;
  await Promise.all(Array.from({ length: Math.min(6, records.length) }, async () => {
    while (position < records.length) {
      const index = position++;
      const record = records[index]!;
      if (record.deal.archivedAt) continue;
      const cached = cache.get(record.deal.id);
      if (cached?.deal.version === record.deal.version) { result[index] = { ...cached, ...record, farm: (cached as T & { farm?: unknown }).farm, tags: (cached as T & { tags?: unknown }).tags }; continue; }
      const detail = await getDetail(record.deal.id);
      cache.set(record.deal.id, detail);
      result[index] = detail;
    }
  }));
  return result;
}
