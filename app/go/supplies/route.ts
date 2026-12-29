import { NextRequest, NextResponse } from "next/server";
import {
  getFunnelDailyTotals,
  upsertFunnelDailyTotals,
} from "@/app/actions/notion";
import {
  SUPPLIES_FUNNEL_KEY,
  SUPPLIES_KAKAO_URL,
  shouldCountSuppliesClick,
} from "@/lib/supplies-link";

export const dynamic = "force-dynamic";

type SuppliesStore = {
  ipDaily: Set<string>;
  today: Record<string, number>;
};

const getStore = () => {
  const globalStore = globalThis as unknown as {
    suppliesClickStore?: SuppliesStore;
  };
  if (!globalStore.suppliesClickStore) {
    globalStore.suppliesClickStore = { ipDaily: new Set<string>(), today: {} };
  }
  return globalStore.suppliesClickStore;
};

const getKoreanDateString = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(
    new Date(),
  );

const getClientIp = (req: NextRequest) => {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
};

const maskIp = (ip: string) => {
  const parts = ip.split(".");
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  return ip === "unknown" ? ip : "masked";
};

/**
 * 자료 링크. 클릭을 센 뒤 오픈카톡으로 보낸다.
 * 같은 IP는 하루 한 번만 센다. 집계가 실패해도 카톡으로는 보낸다.
 */
export async function GET(req: NextRequest) {
  const dateKey = getKoreanDateString();
  const countThisClick = shouldCountSuppliesClick(req);

  if (countThisClick) {
    try {
      const store = getStore();
      const ip = getClientIp(req);
      const ipKey = `${dateKey}|${SUPPLIES_FUNNEL_KEY}|${ip}`;

      if (store.ipDaily.has(ipKey)) {
        console.log("[수영준비물] 같은 접속 중복 클릭 — 숫자 유지", {
          dateKey,
          ip: maskIp(ip),
        });
      } else {
        const current = await getFunnelDailyTotals(dateKey, SUPPLIES_FUNNEL_KEY);
        const previous = current.success
          ? current.totals[0] || 0
          : store.today[dateKey] || 0;
        const next = previous + 1;
        const totals = current.success
          ? { ...current.totals, 0: next }
          : { 0: next, 1: 0, 2: 0, 3: 0, 4: 0 };

        store.ipDaily.add(ipKey);
        store.today[dateKey] = next;

        const saved = await upsertFunnelDailyTotals({
          date: dateKey,
          video: SUPPLIES_FUNNEL_KEY,
          traffic: {
            유입경로: SUPPLIES_FUNNEL_KEY,
            source: SUPPLIES_FUNNEL_KEY,
          },
          totals,
        });

        console.log("[수영준비물] 자료 링크 클릭 집계", {
          dateKey,
          counted: saved.success,
          today: next,
          ip: maskIp(ip),
        });
      }
    } catch (error) {
      console.error("[수영준비물] 집계 실패 — 카톡 이동은 진행", error);
    }
  } else {
    console.log("[수영준비물] 미리보기·봇 요청 — 숫자 올리지 않음");
  }

  return NextResponse.redirect(SUPPLIES_KAKAO_URL, 302);
}
