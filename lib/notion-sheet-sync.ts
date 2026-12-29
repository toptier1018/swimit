import "server-only";
import type { GoogleSheetRowInput } from "@/lib/google-sheets";
import { parseCardPendingStatus } from "@/lib/toss-card-order-meta";
import { isContentConsentVersion } from "@/lib/resistance-content-consent";
import { normalizeScheduleDate, parseEnrollmentClass, resolveRecordedSchedule } from "@/lib/class-schedule-validation";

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
  const parsed = parseEnrollmentClass(full);
  if (parsed) return { 회차: parsed.session, 레인: parsed.lane, 클래스: parsed.className };
  return { 회차: "", 레인: "", 클래스: full };
}

/** 등록된 일정의 실제 수업일(YYYY-MM-DD). 찾지 못하면 추측하지 않고 빈 문자열. */
export function guessClassDate(_region: string, selectedClass: string): string {
  const resolved = resolveRecordedSchedule({ classKey: selectedClass });
  return resolved.ok ? resolved.classDate : "";
}

/** Notion 결제 기록의 일정 확인 */
export function resolveNotionPageSchedule(page: NotionPage) {
  const p = page.properties;
  const classKey = richText(p["선택된 클래스"]);
  const cardMeta = parseCardPendingStatus(richText(p["카드결제 메타"]));
  const receivedAt = formatNotionDateForSheet(dateStart(p["결제 진행 시간"]));
  return {
    orderNumber: richText(p["주문번호"]),
    classKey,
    scheduleId: cardMeta?.scheduleId || "",
    classDate: cardMeta?.scheduleDate || "",
    check: resolveRecordedSchedule({
      classKey,
      scheduleId: cardMeta?.scheduleId,
      classDate: cardMeta?.scheduleDate,
      appliedOn: normalizeScheduleDate(receivedAt),
    }),
  };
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
  const { check } = resolveNotionPageSchedule(page);
  // 일정을 확정하지 못하면 날짜를 비워 두고 오류로 남긴다.
  const isoDate = check.ok ? check.classDate : "";
  const sheetLocation = check.ok ? check.center : region;
  const sheetLink = check.ok ? check.link : "";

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
    ...(check.ok ? { scheduleId: check.scheduleId, scheduleDate: check.classDate } : {}),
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

export async function fetchNotionPageByOrderNumber(orderNumber: string): Promise<NotionPage | null> {
  const notionApiKey = process.env.NOTION_API_KEY;
  const databaseId = process.env.NOTION_DATABASE_ID;
  if (!notionApiKey || !databaseId) throw new Error("NOTION_API_KEY 또는 NOTION_DATABASE_ID가 없습니다.");
  const response = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${notionApiKey}`,
      "Content-Type": "application/json",
      "Notion-Version": "2022-06-28",
    },
    body: JSON.stringify({ filter: { property: "주문번호", rich_text: { equals: orderNumber } }, page_size: 2 }),
  });
  if (!response.ok) throw new Error(`Notion 조회 실패: ${response.status}`);
  const data = (await response.json()) as { results: NotionPage[] };
  return data.results.length === 1 ? data.results[0] : null;
}