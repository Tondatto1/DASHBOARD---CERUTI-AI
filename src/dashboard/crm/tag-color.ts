export function crmTagStyle(color: string | null | undefined): { color: string; borderColor: string; backgroundColor: string } {
  const fallback = "#475569";
  const safeColor = color?.trim() || fallback;
  const match = /^#([\da-f]{6})$/iu.exec(safeColor);
  if (!match) return { color: safeColor, borderColor: safeColor, backgroundColor: "#f8fafc" };
  const hex = match[1]!;
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  return { color: safeColor, borderColor: safeColor, backgroundColor: `rgba(${red}, ${green}, ${blue}, 0.08)` };
}
