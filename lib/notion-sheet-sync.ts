import "server-only";
import type { GoogleSheetRowInput } from "@/lib/google-sheets";
import { parseCardPendingStatus } from "@/lib/toss-card-order-meta";
import { isContentConsentVersion } from "@/lib/resistance-content-consent";
import { resolveClassScheduleFromEnrollmentKey, buildSheetScheduleLink } from "@/lib/class-schedule-data";

type NotionRichText = { plain_text?: string };
type NotionPage = {
  id: string;
  properties: Record<string, unknown>;
};

function richText(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const arr = (prop as { rich_text?: NotionRichText[] }).rich_text;
  if (!Array.isArray(arr)) return "";
  return arr.map((t) => t.plain_text ?? "").join("").trim();
}

function titleText(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const arr = (prop as { title?: NotionRichText[] }).title;
  if (!Array.isArray(arr)) return "";
  return arr.map((t) => t.plain_text ?? "").join("").trim();
}

/** 유입경로 속성은 텍스트/선택 등 형식이 섞일 수 있어 모두 읽습니다 */
function anyText(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const p = prop as {
    rich_text?: NotionRichText[];
    title?: NotionRichText[];
    select?: { name?: string };
    multi_select?: { name?: string }[];
    url?: string;
  };
  if (Array.isArray(p.rich_text)) {
    return p.rich_text.map((t) => t.plain_text ?? "").join("").trim();
  }
  if (Array.isArray(p.title)) {
    return p.title.map((t) => t.plain_text ?? "").join("").trim();
  }
  if (p.select?.name) return p.select.name.trim();
  if (Array.isArray(p.multi_select)) {
    return p.multi_select.map((s) => s.name ?? "").filter(Boolean).join(", ");
  }
  if (typeof p.url === "string") return p.url.trim();
  return "";
}

function dateStart(prop: unknown): string {
  if (!prop || typeof prop !== "object") return "";
  const start = (prop as { date?: { start?: string } }).date?.start;
  return start ?? "";
}

/** Notion 결제 진행 시간 → 시트 접수일시 형식 (KST) */
export function formatNotionDateForSheet(iso: string): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const parts = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    const year = get("year");
    const month = get("month");
    const day = get("day");
    const hour = get("hour");
    const minute = get("minute");
    const second = get("second");
    return `${year}-${month}-${day} ${hour}:${minute}:${second}`;
  } catch {
    return iso.slice(0, 19).replace("T", " ");
  }
}

/** `[은평 7/5] 1부 특강 자유형` 또는 레거시 `[김포] 1부 특강 1레인 평영 A (초급)` 파싱 */
export function parseSelectedClassFull(full: string): {
  회차: string;
  레인: string;
  클래스: string;
} {
  const strokeMatch = full.match(
    /^\[[^\]]+\]\s+(\d+부\s*특강)\s+(자유형|평영|접영|스타트)$/,
  );
  if (strokeMatch) {
    // 스타트는 회차 1부 고정 (수업시간은 별도)
    if (strokeMatch[2] === "스타트") {
      return { 회차: "1부", 레인: "미배정", 클래스: "스타트" };
    }
    const 회차 =
      strokeMatch[1].replace(/\s+/g, " ").match(/\d+부/)?.[0] ?? strokeMatch[1];
    return { 회차, 레인: "미배정", 클래스: strokeMatch[2] };
  }

  // 레거시: ... 특강 스타트·턴 연결 → 시트 클래스 `스타트` · 회차 1부
  const startTurnLegacy = full.match(
    /^\[[^\]]+\]\s+(\d+부\s*특강)\s+스타트·턴\s*연결$/,
  );
  if (startTurnLegacy) {
    return { 회차: "1부", 레인: "미배정", 클래스: "스타트" };
  }

  const m = full.match(/^\[[^\]]+\]\s+(\d+부\s*특강)\s+(\d+레인)\s+(.+)$/);
  if (m) {
    const 회차 = m[1].replace(/\s+/g, " ").match(/\d+부/)?.[0] ?? m[1];
    const title = m[3].trim();
    let 클래스 = title;
    if (title.includes("자유형")) 클래스 = "자유형";
    else if (title.includes("평영")) 클래스 = "평영";
    else if (title.includes("접영")) 클래스 = "접영";
    return { 회차, 레인: m[2], 클래스 };
  }
  return { 회차: "", 레인: "", 클래스: full };
}

/** 지역명 + classes 목록으로 특강 날짜 추정 */
const CLASS_DATES_BY_REGION: Record<string, string> = {
  서초: "2026-05-31",
  김포: "2026-06-14",
  화성: "2026-06-21",
  목동: "2026-06-28",
  "목동7/26": "2026-07-26",
  "목동8/30": "2026-08-30",
  "목동10/18": "2026-10-18",
  "부산8/30": "2026-08-30",
  "부산9/6": "2026-09-06",
  "부산10/4": "2026-10-04",
  은평: "2026-07-05",
  "은평9/13": "2026-09-13",
  "중구10/11": "2026-10-11",
  삼정: "2026-07-05",
  인천: "2026-07-12",
  청라: "2026-07-12",
  "청라9/27": "2026-09-27",
  동탄: "2026-07-19",
  "동탄8/23": "2026-08-23",
  "동탄10/25": "2026-10-25",
  "부산11/8": "2026-11-08",
  "강남11/15": "2026-11-15",
  "목동11/22": "2026-11-22",
  "동탄11/29": "2026-11-29",
  "대구12/5": "2026-12-05",
  "부산12/6": "2026-12-06",
  "은평12/12": "2026-12-12",
  "은평12/13": "2026-12-12",
  "은평1/16": "2027-01-16",
  "송파12/19": "2026-12-19",
  "송파1/23": "2027-01-23",
  "목동12/20": "2026-12-20",
  "동탄12/27": "2026-12-27",
  "목동9/20": "2026-09-20",
  스윔스튜디오제이: "2026-07-19",
};

/** 지역·선택된 클래스 문자열에서 특강 날짜(YYYY-MM-DD) 추정 */
export function guessClassDate(region: string, selectedClass: string): string {
  // 1) enrollment key의 [지역 M/D]를 CLASS_SCHEDULES 정본으로 해석 (가장 안전)
  const fromKey = resolveClassScheduleFromEnrollmentKey(selectedClass);
  if (fromKey) return fromKey.isoDate;

  const datedClassLabel = selectedClass.match(/^\[[^\]]*?(\d{1,2})\/(\d{1,2})\]/);
  if (datedClassLabel) {
    const month = datedClassLabel[1].padStart(2, "0");
    const day = datedClassLabel[2].padStart(2, "0");
    return `2026-${month}-${day}`;
  }

  // 2) 긴 키부터 매칭 (동탄10/25가 동탄보다 먼저)
  const keys = Object.keys(CLASS_DATES_BY_REGION).sort(
    (a, b) => b.length - a.length,
  );
  for (const key of keys) {
    if (region.includes(key) || selectedClass.includes(key)) {
      return CLASS_DATES_BY_REGION[key];
    }
  }
  if (selectedClass.includes("서초")) return CLASS_DATES_BY_REGION["서초"];
  if (selectedClass.includes("김포")) return CLASS_DATES_BY_REGION["김포"];
  if (selectedClass.includes("화성")) return CLASS_DATES_BY_REGION["화성"];
  if (selectedClass.includes("목동")) return CLASS_DATES_BY_REGION["목동"];
  if (selectedClass.includes("은평") || selectedClass.includes("삼정"))
    return CLASS_DATES_BY_REGION["은평"];
  if (selectedClass.includes("인천") || selectedClass.includes("청라"))
    return CLASS_DATES_BY_REGION["인천"];
  if (
    selectedClass.includes("동탄") ||
    selectedClass.includes("스윔스튜디오")
  )
    return CLASS_DATES_BY_REGION["동탄"];
  return "";
}

export function notionPageToSheetRow(page: NotionPage): GoogleSheetRowInput | null {
  const p = page.properties;
  const orderNumber = richText(p["주문번호"]);
  if (!orderNumber) return null;

  const name = titleText(p["이름"]);
  const phoneRaw = richText(p["전화번호"]);
  const selectedClass = richText(p["선택된 클래스"]);
  const region = richText(p["지역"]);
  const status = richText(p["가상계좌 입금 정보"]) || "입금대기";
  const parsed = parseSelectedClassFull(selectedClass);
  const cardMeta = parseCardPendingStatus(richText(p["카드결제 메타"]));

  const paymentIso = dateStart(p["결제 진행 시간"]);
  const resolved = resolveClassScheduleFromEnrollmentKey(selectedClass);
  const isoDate = resolved?.isoDate || guessClassDate(region, selectedClass);
  const sheetLocation = resolved?.location || region;
  const sheetLink = isoDate
    ? buildSheetScheduleLink({
        session: parsed.회차 || "1부",
        lane: parsed.레인 || "미배정",
        isoDate,
      })
    : "";

  return {
    접수일시: formatNotionDateForSheet(paymentIso),
    신청번호: orderNumber,
    이름: name,
    전화번호: phoneRaw ? `'${phoneRaw.replace(/-/g, "")}` : "",
    이메일: richText(p["이메일 (특강/ 수영 제품 할인 정보를 제공합니다)"]),
    성별: richText(p["성별"]),
    거주지역: richText(p["거주지역"]),
    수영경력: richText(p["수영을 배우신 지 얼마나 되셨나요?"]),
    통증부위: richText(
      p["수영 후 통증이 느껴지거나 불편한 부위가 있나요? (중복 선택 가능)"],
    ),
    해결문제: richText(p["이번 특강을 통해 가장 해결하고 싶은 단 하나는 무엇인가요?"]),
    클래스: parsed.클래스,
    회차: parsed.회차,
    레인: parsed.레인,
    날짜: isoDate,
    특강지역: sheetLocation,
    예약상태: status,
    링크: sheetLink,
    유입경로: anyText(p["유입경로"]) || "direct",
    video: anyText(p["video"]),
    source: anyText(p["source"]),
    utm_source: anyText(p["utm_source"]),
    utm_medium: anyText(p["utm_medium"]),
    utm_campaign: anyText(p["utm_campaign"]),
    contentConsent:
      cardMeta?.contentConsent &&
      cardMeta.contentConsentAt &&
      isContentConsentVersion(cardMeta.contentConsentVersion)
        ? {
            agreed: true,
            agreedAt: cardMeta.contentConsentAt,
            version: cardMeta.contentConsentVersion,
            className: selectedClass,
          }
        : null,
  };
}

export async function fetchAllNotionPaymentPages(): Promise<NotionPage[]> {
  const notionApiKey = process.env.NOTION_API_KEY;
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!notionApiKey || !databaseId) {
    throw new Error("NOTION_API_KEY 또는 NOTION_DATABASE_ID가 없습니다.");
  }

  const pages: NotionPage[] = [];
  let cursor: string | undefined;

  do {
    const response = await fetch(
      `https://api.notion.com/v1/databases/${databaseId}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${notionApiKey}`,
          "Content-Type": "application/json",
          "Notion-Version": "2022-06-28",
        },
        body: JSON.stringify({
          filter: {
            property: "주문번호",
            rich_text: { is_not_empty: true },
          },
          sorts: [
            {
              property: "결제 진행 시간",
              direction: "ascending",
            },
          ],
          start_cursor: cursor,
          page_size: 100,
        }),
      },
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(
        `Notion 조회 실패: ${(err as { message?: string }).message ?? response.statusText}`,
      );
    }

    const data = (await response.json()) as {
      results: NotionPage[];
      has_more: boolean;
      next_cursor: string | null;
    };
    pages.push(...data.results);
    cursor = data.has_more ? (data.next_cursor ?? undefined) : undefined;
  } while (cursor);

  console.log("[시트복구] Notion 결제 건 조회:", pages.length);
  return pages;
}
