export type CenterSheetMap = {
  centerKey: string;
  label: string;
  confirmedSheet: string | null;
  alimtalkSheets: string[];
};

/** 탭 이름에서 센터 라벨·역할 추출 */
export function discoverCenterSheets(titles: string[]): CenterSheetMap[] {
  const map = new Map<string, CenterSheetMap>();

  const ensure = (label: string) => {
    const key = label.trim();
    if (!map.has(key)) {
      map.set(key, {
        centerKey: key,
        label: key,
        confirmedSheet: null,
        alimtalkSheets: [],
      });
    }
    return map.get(key)!;
  };

  for (const title of titles) {
    if (title.includes("확정 수강자")) {
      const label = title.replace(/\s*확정 수강자\s*$/, "").trim();
      if (label) ensure(label).confirmedSheet = title;
      continue;
    }
    if (
      title.includes("예약확정알림톡") ||
      title.includes("예약확정알림톡발송")
    ) {
      let label = title
        .replace(/\s*특강\s*예약확정알림톡발송?\s*$/, "")
        .replace(/\s*진단\s*예약확정알림톡발송?\s*$/, "")
        .replace(/\s*예약확정알림톡발송?\s*$/, "")
        .replace(/\s*예약확정알림톡\s*$/, "")
        .trim();
      // 앞뒤 공백 이중 공백 정리
      label = label.replace(/\s{2,}/g, " ").trim();
      if (label) ensure(label).alimtalkSheets.push(title);
    }
  }

  return [...map.values()].sort((a, b) => a.label.localeCompare(b.label, "ko"));
}

export async function getOpsCenterSheetMaps(force = false) {
  const { listOpsSheetTitles } = await import("@/lib/ops-admin/sheets-client");
  const titles = await listOpsSheetTitles(force);
  return { titles, centers: discoverCenterSheets(titles) };
}

export function findHeaderIndex(
  header: string[],
  candidates: string[],
): number {
  for (const name of candidates) {
    const idx = header.findIndex((h) => String(h || "").trim() === name);
    if (idx >= 0) return idx;
  }
  // 부분 일치 보조
  for (const name of candidates) {
    const idx = header.findIndex((h) =>
      String(h || "").trim().includes(name),
    );
    if (idx >= 0) return idx;
  }
  return -1;
}

export function cell(row: string[], idx: number): string {
  if (idx < 0) return "";
  return String(row[idx] ?? "").trim();
}
