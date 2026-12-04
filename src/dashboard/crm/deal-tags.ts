export function buildCrmDealTagIds(tagIds: readonly string[]): string[] {
  return [...new Set(tagIds.map((id) => id.trim()).filter(Boolean))];
}

export function withCrmDealTags<T extends Record<string, unknown>>(deal: T, tagIds: readonly string[]) {
  return { ...deal, tagIds: buildCrmDealTagIds(tagIds) };
}
