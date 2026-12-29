import "server-only";
import { OPS_SHEETS } from "@/lib/ops-admin/constants";
import { normalizeOpsDate } from "@/lib/ops-admin/dates";
import { cell, findHeaderIndex } from "@/lib/ops-admin/mapping";
import { readOpsSheetValues } from "@/lib/ops-admin/sheets-client";

export type OpsApplication = {
  orderNumber: string;
  name: string;
  phone: string;
  email: string;
  gender: string;
  experience: string;
  pain: string;
  goal: string;
  classRaw: string;
  classActual: string;
  session: string;
  lane: string;
  date: string;
  center: string;
  reservationStatus: string; // Q from applicants / ops
  confirmedStatus: string; // R
  paymentStatus: string; // S
  lastNotify: string; // T
  source: "ops" | "applicant" | "vip";
  program: "특강" | "진단" | "스타트·턴" | "기타";
};

function classifyProgram(className: string): OpsApplication["program"] {
  const c = className.trim();
  if (/진단/.test(c)) return "진단";
  if (/스타트|턴/.test(c)) return "스타트·턴";
  if (!c) return "기타";
  return "특강";
}

function normalizePhone(raw: string): string {
  return String(raw || "").replace(/\D/g, "");
}

export async function loadApplicantUniverse(force = false): Promise<{
  applications: OpsApplication[];
  fetchedAt: string;
  cached: boolean;
}> {
  const [raw, ops, vip, vipRaw] = await Promise.all([
    readOpsSheetValues({ sheetName: OPS_SHEETS.applicants, force }),
    readOpsSheetValues({ sheetName: OPS_SHEETS.ops, force }),
    readOpsSheetValues({
      sheetName: "스윔잇 vip",
      force,
    }).catch(() => ({
      values: [] as string[][],
      fetchedAt: new Date().toISOString(),
      cached: false,
    })),
    // VIP 날짜는 "4월 19일"처럼 연도 없이 보여 원본 값을 함께 읽는다.
    readOpsSheetValues({ sheetName: "스윔잇 vip", force, rawDates: true }).catch(() => ({
      values: [] as string[][],
    })),
  ]);

  if (!ops.values.length) {
    throw new Error("스윔잇 수강자 운영 시트를 읽지 못했습니다.");
  }

  const opsH = ops.values[0];
  const opsIdx = {
    order: findHeaderIndex(opsH, ["신청번호"]),
    name: findHeaderIndex(opsH, ["이름"]),
    phone: findHeaderIndex(opsH, ["전화번호"]),
    email: findHeaderIndex(opsH, ["이메일"]),
    gender: findHeaderIndex(opsH, ["성별"]),
    experience: findHeaderIndex(opsH, ["수영경력"]),
    pain: findHeaderIndex(opsH, ["통증부위"]),
    goal: findHeaderIndex(opsH, ["해결문제"]),
    classRaw: findHeaderIndex(opsH, ["클래스"]),
    classActual: findHeaderIndex(opsH, ["실제 클래스"]),
    session: findHeaderIndex(opsH, ["회차"]),
    lane: findHeaderIndex(opsH, ["레인"]),
    date: findHeaderIndex(opsH, ["날짜"]),
    center: findHeaderIndex(opsH, ["특강지역"]),
    reserve: findHeaderIndex(opsH, ["예약상태"]),
    confirmed: findHeaderIndex(opsH, ["확정예약상태"]),
    payment: findHeaderIndex(opsH, ["입금상태"]),
    lastNotify: findHeaderIndex(opsH, ["마지막알림"]),
  };

  const rawByOrder = new Map<string, string[]>();
  if (raw.values.length) {
    const rh = raw.values[0];
    const rOrder = findHeaderIndex(rh, ["신청번호"]);
    for (let i = 1; i < raw.values.length; i++) {
      const order = cell(raw.values[i], rOrder);
      if (order) rawByOrder.set(order, raw.values[i]);
    }
  }

  const applications: OpsApplication[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < ops.values.length; i++) {
    const row = ops.values[i];
    const order = cell(row, opsIdx.order);
    if (!order || seen.has(order)) continue;
    seen.add(order);
    const classActual =
      cell(row, opsIdx.classActual) || cell(row, opsIdx.classRaw);
    applications.push({
      orderNumber: order,
      name: cell(row, opsIdx.name),
      phone: normalizePhone(cell(row, opsIdx.phone)),
      email: cell(row, opsIdx.email),
      gender: cell(row, opsIdx.gender),
      experience: cell(row, opsIdx.experience),
      pain: cell(row, opsIdx.pain),
      goal: cell(row, opsIdx.goal),
      classRaw: cell(row, opsIdx.classRaw),
      classActual,
      session: cell(row, opsIdx.session),
      lane: cell(row, opsIdx.lane),
      date: normalizeOpsDate(cell(row, opsIdx.date)),
      center: cell(row, opsIdx.center),
      reservationStatus: cell(row, opsIdx.reserve),
      confirmedStatus: cell(row, opsIdx.confirmed),
      paymentStatus: cell(row, opsIdx.payment),
      lastNotify: cell(row, opsIdx.lastNotify),
      source: "ops",
      program: classifyProgram(classActual),
    });
  }

  // 신청만 있고 운영에 아직 없는 건 (신청번호 기준)
  if (raw.values.length) {
    const rh = raw.values[0];
    const idx = {
      order: findHeaderIndex(rh, ["신청번호"]),
      name: findHeaderIndex(rh, ["이름"]),
      phone: findHeaderIndex(rh, ["전화번호"]),
      email: findHeaderIndex(rh, ["이메일"]),
      gender: findHeaderIndex(rh, ["성별"]),
      experience: findHeaderIndex(rh, ["수영경력"]),
      pain: findHeaderIndex(rh, ["통증부위"]),
      goal: findHeaderIndex(rh, ["해결문제"]),
      classRaw: findHeaderIndex(rh, ["클래스"]),
      session: findHeaderIndex(rh, ["회차"]),
      lane: findHeaderIndex(rh, ["레인"]),
      date: findHeaderIndex(rh, ["날짜"]),
      center: findHeaderIndex(rh, ["특강지역"]),
      reserve: findHeaderIndex(rh, ["예약상태"]),
    };
    for (let i = 1; i < raw.values.length; i++) {
      const row = raw.values[i];
      const order = cell(row, idx.order);
      if (!order || seen.has(order)) continue;
      seen.add(order);
      const classRaw = cell(row, idx.classRaw);
      applications.push({
        orderNumber: order,
        name: cell(row, idx.name),
        phone: normalizePhone(cell(row, idx.phone)),
        email: cell(row, idx.email),
        gender: cell(row, idx.gender),
        experience: cell(row, idx.experience),
        pain: cell(row, idx.pain),
        goal: cell(row, idx.goal),
        classRaw,
        classActual: classRaw,
        session: cell(row, idx.session),
        lane: cell(row, idx.lane),
        date: normalizeOpsDate(cell(row, idx.date)),
        center: cell(row, idx.center),
        reservationStatus: cell(row, idx.reserve),
        confirmedStatus: "",
        paymentStatus: "",
        lastNotify: "",
        source: "applicant",
        program: classifyProgram(classRaw),
      });
    }
  }

  // VIP (신청번호 없음 → vip-{phone}-{date}-{class})
  if (vip.values.length > 1) {
    const vh = vip.values[0];
    const vIdx = {
      name: findHeaderIndex(vh, ["이름", "고객명"]),
      phone: findHeaderIndex(vh, ["전화번호", "휴대폰"]),
      gender: findHeaderIndex(vh, ["성별"]),
      experience: findHeaderIndex(vh, ["수영경력"]),
      pain: findHeaderIndex(vh, ["통증부위"]),
      goal: findHeaderIndex(vh, ["해결문제"]),
      classActual: findHeaderIndex(vh, ["실제 클래스", "클래스"]),
      session: findHeaderIndex(vh, ["회차", "타임"]),
      date: findHeaderIndex(vh, ["날짜"]),
      center: findHeaderIndex(vh, ["특강지역", "장소"]),
      confirmed: findHeaderIndex(vh, ["확정예약상태"]),
      payment: findHeaderIndex(vh, ["입금상태"]),
      lastNotify: findHeaderIndex(vh, ["마지막알림"]),
      reserve: findHeaderIndex(vh, ["예약상태"]),
    };
    for (let i = 1; i < vip.values.length; i++) {
      const row = vip.values[i];
      const name = cell(row, vIdx.name);
      const phone = normalizePhone(cell(row, vIdx.phone));
      const date = normalizeOpsDate(cell(vipRaw.values[i] || row, vIdx.date));
      const classActual = cell(row, vIdx.classActual);
      if (!name && !phone) continue;
      const order = `VIP-${phone || "x"}-${date || "x"}-${classActual || "x"}`;
      if (seen.has(order)) continue;
      seen.add(order);
      applications.push({
        orderNumber: order,
        name,
        phone,
        email: "",
        gender: cell(row, vIdx.gender),
        experience: cell(row, vIdx.experience),
        pain: cell(row, vIdx.pain),
        goal: cell(row, vIdx.goal),
        classRaw: classActual,
        classActual,
        session: cell(row, vIdx.session),
        lane: "",
        date,
        center: cell(row, vIdx.center),
        reservationStatus: cell(row, vIdx.reserve),
        confirmedStatus: cell(row, vIdx.confirmed),
        paymentStatus: cell(row, vIdx.payment),
        lastNotify: cell(row, vIdx.lastNotify),
        source: "vip",
        program: classifyProgram(classActual),
      });
    }
  }

  console.log("[운영엔진] 신청 유니버스:", {
    total: applications.length,
    ops: applications.filter((a) => a.source === "ops").length,
    vip: applications.filter((a) => a.source === "vip").length,
    applicantOnly: applications.filter((a) => a.source === "applicant").length,
  });

  return {
    applications,
    fetchedAt: ops.fetchedAt,
    cached: ops.cached && raw.cached,
  };
}

export function isConfirmedPaid(app: OpsApplication) {
  return (
    app.confirmedStatus.replace(/\s/g, "") === "예약확정" &&
    app.paymentStatus.replace(/\s/g, "") === "입금완료"
  );
}

export function matchesClassProgram(
  className: string,
  program: string,
  hasStartTurnRowSameDayCenter: boolean,
) {
  const c = className.trim();
  if (program === "진단") return /진단/.test(c);
  if (program === "스타트·턴") return /스타트|턴/.test(c);
  if (program === "특강") {
    if (hasStartTurnRowSameDayCenter) {
      return !/진단|스타트|턴/.test(c);
    }
    return !/진단/.test(c);
  }
  return true;
}
