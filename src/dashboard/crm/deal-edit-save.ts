import type { CrmDealRecord, CrmTag } from "./api";

export type CrmDealEditResult = {
  ok: boolean;
  record: CrmDealRecord;
  fieldsSaved: boolean;
  tagsSaved: boolean;
  error?: unknown;
};

type Input = {
  record: CrmDealRecord;
  changes: Record<string, unknown>;
  tagIds: readonly string[];
  tagIdsAtStart: readonly string[];
  tags: readonly CrmTag[];
  patch: (record: CrmDealRecord, body: Record<string, unknown>) => Promise<CrmDealRecord>;
  setTags: (id: string, body: { tagIds: string[]; expectedVersion: number }) => Promise<{ version: number }>;
};

function normalizedIds(ids: readonly string[]) {
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))].sort();
}

export async function saveCrmDealEdit(input: Input): Promise<CrmDealEditResult> {
  let record = input.record;
  let fieldsSaved = false;
  const tagIds = [...new Set(input.tagIds.map((id) => id.trim()).filter(Boolean))];
  const tagsChanged = normalizedIds(tagIds).join("\u0000") !== normalizedIds(input.tagIdsAtStart).join("\u0000");

  if (Object.keys(input.changes).length > 0) {
    try {
      record = await input.patch(record, { ...input.changes, expectedVersion: record.deal.version });
      fieldsSaved = true;
    } catch (error) {
      return { ok: false, record, fieldsSaved, tagsSaved: false, error };
    }
  }

  if (!tagsChanged) return { ok: true, record, fieldsSaved, tagsSaved: true };

  try {
    const result = await input.setTags(record.deal.id, { tagIds, expectedVersion: record.deal.version });
    const selectedTags = tagIds.map((id) => input.tags.find((tag) => tag.id === id)).filter((tag): tag is CrmTag => Boolean(tag));
    record = {
      ...record,
      deal: { ...record.deal, version: result.version },
      tags: selectedTags,
    };
    return { ok: true, record, fieldsSaved, tagsSaved: true };
  } catch (error) {
    const latestRecord = (error as { latestRecord?: CrmDealRecord } | null)?.latestRecord;
    if (latestRecord?.deal.id === record.deal.id && latestRecord.deal.version > record.deal.version) record = latestRecord;
    return { ok: false, record, fieldsSaved, tagsSaved: false, error };
  }
}
