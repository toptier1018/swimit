/**
 * 유튜브 「수영준비물」 영상 무료 자료 링크 집계.
 * 기존 퍼널 DB에 video 키 supplies 로 저장하고, 「0. 유입」 칸에 클릭 수를 넣는다.
 */
export const SUPPLIES_FUNNEL_KEY = "supplies";
export const SUPPLIES_KAKAO_URL = "https://open.kakao.com/o/pk7VePci";
export const SUPPLIES_COUNT_PATH = "/go/supplies";

const BOT_UA =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|curl|wget|python-requests|go-http-client|scrapy|headless/i;

/** 링크 미리보기·봇 요청은 숫자를 올리지 않는다. */
export function shouldCountSuppliesClick(request: {
  headers: Headers;
}): boolean {
  const purpose = `${request.headers.get("purpose") || ""} ${request.headers.get("sec-purpose") || ""}`;
  if (/prefetch|preview|prerender/i.test(purpose)) return false;

  const ua = request.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua)) return false;
  return true;
}
