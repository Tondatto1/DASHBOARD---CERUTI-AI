import type { CrmTag } from "../../dashboard/crm/api";
import { crmTagStyle } from "../../dashboard/crm/tag-color";

export function CRMTagChip({ tag, className = "" }: { tag: Pick<CrmTag, "name" | "color">; className?: string }) {
  return <span title={tag.name} className={`inline-flex max-w-full items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${className}`} style={crmTagStyle(tag.color)}>{tag.name}</span>;
}
