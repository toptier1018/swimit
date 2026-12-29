/**
 * 수업 연도·일정 검증 테스트: node scripts/test-class-schedule.cjs
 * 실제 신청·결제 코드를 실행하되 구글 시트·Notion·토스·알림톡은 메모리 가짜로 대체한다.
 */
const assert = require("node:assert/strict");
const { createLoader } = require("./load-ts-module.cjs");

let now = 0;
const setNow = (iso) => { now = Date.parse(`${iso}T12:00:00+09:00`); };
class TestDate extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
}

const RAW = "스윔잇 수강자", OPS = "스윔잇 수강자 운영", VIP = "스윔잇 vip", ERR = "일정오류기록";
const COMMON = ["접수일시", "신청번호", "이름", "전화번호", "이메일", "성별", "거주지역", "수영경력", "통증부위", "해결문제", "클래스", "회차", "레인", "날짜", "특강지역"];
const RAW_H = [...COMMON, "예약상태", "링크", "입금기한", "대기순번", "", "유입경로", "video", "source", "utm_source", "utm_medium", "utm_campaign", "콘텐츠 활용 동의 여부", "콘텐츠 활용 동의 일시", "콘텐츠 활용 동의 약관 버전", "예약 혜택", "할인 전 금액", "예약 할인액", "할인 후 예정 금액", "혜택 확정 일시", "토스주문번호", "확정예약상태", "입금상태"];
const OPS_H = [...COMMON, "실제 클래스", "예약상태", "확정예약상태", "입금상태", "마지막알림", "변경클래스", "환불유형", "환불금액", "정원키", "입금확인일", "입금기한"];
const VIP_H = ["접수일시", "이름", "전화번호", "이메일", "성별", "거주지역", "수영경력", "통증부위", "해결문제", "클래스", "회차", "레인", "날짜", "특강지역", "실제 클래스", "기수", "예약상태", "확정예약상태", "입금상태", "마지막알림"];

const colIdx = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const colName = (i) => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const serial = (iso) => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000;
const fromSerial = (n) => new Date(Date.UTC(1899, 11, 30) + n * 86400000).toISOString().slice(0, 10);

function makeWorld() {
  const book = { [RAW]: [[...RAW_H]], [OPS]: [[...OPS_H]], [VIP]: [[...VIP_H]], 운영변경이력: [[]] };
  const notes = {};
  const world = { book, notes, notion: {}, sent: [], tossConfirms: 0, tossDone: false };

  // 운영 시트는 실제처럼 수강자 시트 A:O를 수식으로 가져온다.
  const syncOps = () => {
    book[RAW].slice(1).forEach((r, i) => {
      const o = (book[OPS][i + 1] ||= []);
      for (let c = 0; c < 15; c++) o[c] = r[c] ?? "";
      o[15] = o[20] || r[10] || "";
      o[16] = r[15] || "";
      const d = typeof r[13] === "number" ? fromSerial(r[13]) : r[13];
      o[23] = `${d}-${r[11]}-${o[15]}-${r[14]}`;
    });
  };
  const parse = (range) => {
    const [, name, a1] = range.match(/^'([^']+)'!(.+)$/);
    if (!book[name]) throw new Error(`Unable to parse range: ${range}`);
    const [s, e] = a1.split(":");
    const p = (x) => { const m = x.match(/^([A-Z]*)(\d*)$/); return { c: m[1] ? colIdx(m[1]) : null, r: m[2] ? Number(m[2]) - 1 : null }; };
    const A = p(s), B = p(e || s);
    return { name, rows: book[name], c1: A.c ?? 0, r1: A.r ?? 0, c2: B.c ?? 60, r2: B.r ?? Infinity };
  };
  const clean = (v, opt) => (opt === "USER_ENTERED" && typeof v === "string" && v.startsWith("'") ? v.slice(1) : v);
  const write = (range, values, opt) => {
    const g = parse(range);
    values.forEach((row, i) => row.forEach((v, j) => { (g.rows[g.r1 + i] ||= [])[g.c1 + j] = clean(v, opt); }));
    return { data: {} };
  };
  const titles = () => Object.keys(book);
  const spreadsheets = {
    get: async ({ ranges }) => {
      if (ranges) {
        const g = parse(ranges[0]);
        return { data: { sheets: [{ data: [{ rowData: [{ values: [{ note: notes[g.r1] || "" }] }] }] }] } };
      }
      return { data: { sheets: titles().map((title, sheetId) => ({ properties: { title, sheetId, gridProperties: { columnCount: 60 } } })) } };
    },
    batchUpdate: async ({ requestBody }) => {
      for (const q of requestBody.requests) {
        if (q.addSheet) book[q.addSheet.properties.title] = [];
        if (q.updateCells) {
          const { range, rows } = q.updateCells;
          const cell = rows[0].values[0];
          notes[range.startRowIndex] = cell.note;
          if (cell.userEnteredValue) book[titles()[range.sheetId]][range.startRowIndex][range.startColumnIndex] = cell.userEnteredValue.stringValue;
        }
      }
      return { data: {} };
    },
    values: {
      get: async ({ range, valueRenderOption }) => {
        syncOps();
        const g = parse(range);
        const values = g.rows.slice(g.r1, g.r2 === Infinity ? undefined : g.r2 + 1).map((row) =>
          Array.from(row.slice(g.c1, g.c2 + 1), (v, j) => {
            if (v == null) return "";
            if (valueRenderOption === "UNFORMATTED_VALUE") return v;
            if (typeof v === "number" && g.name === VIP && [0, 12].includes(g.c1 + j)) {
              const [, m, d] = fromSerial(v).split("-").map(Number);
              return `${m}월 ${d}일`;
            }
            return String(v);
          }));
        return { data: { values } };
      },
      update: async ({ range, requestBody, valueInputOption }) => write(range, requestBody.values, valueInputOption),
      batchUpdate: async ({ requestBody }) => { requestBody.data.forEach((d) => write(d.range, d.values, requestBody.valueInputOption)); return { data: {} }; },
      append: async ({ range, requestBody, valueInputOption }) => {
        const g = parse(range);
        const n = g.rows.length + 1;
        const row = requestBody.values[0];
        g.rows.push(Array.from(row, (v) => clean(v, valueInputOption)));
        return { data: { updates: { updatedRange: `'${g.name}'!A${n}:${colName(row.length - 1)}${n}` } } };
      },
    },
  };

  world.row = (order, sheet = RAW) => {
    syncOps();
    const [h, ...rows] = book[sheet];
    const r = rows.find((x) => x[1] === order);
    return r && Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]));
  };
  world.set = (order, patch, sheet = RAW) => {
    syncOps();
    const [h, ...rows] = book[sheet];
    const r = rows.find((x) => x[1] === order);
    for (const [k, v] of Object.entries(patch)) r[h.indexOf(k)] = v;
  };
  world.add = (obj, sheet = RAW) => { book[sheet].push(book[sheet][0].map((k) => obj[k] ?? "")); return book[sheet].length; };
  world.rowNo = (order) => book[RAW].findIndex((r) => r[1] === order) + 1;
  world.errors = () => (book[ERR] || []).slice(1).map((r) => ({ kind: r[1], source: r[2], order: r[3], code: r[4], status: r[9] }));

  const rt = (t) => ({ rich_text: t ? [{ plain_text: t }] : [] });
  const toPage = (n) => ({ id: n.pageId, properties: {
    주문번호: rt(n.orderNumber), 이름: { title: [{ plain_text: n.applicant.name }] }, 전화번호: rt(n.applicant.phone),
    "선택된 클래스": rt(n.selectedClass), 지역: rt(n.region), "가상계좌 입금 정보": rt(n.status),
    "카드결제 메타": rt(n.cardMetaRaw), "결제 진행 시간": { date: { start: n.paymentStartedAt } },
  } });
  world.page = (pageId = "p1") => (world.notion[pageId] ||= { success: true, pageId, applicant: { name: "테스트", phone: "01000000000", gender: "남성" } });
  world.toPage = toPage;

  const reply = (body, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const fakeFetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    if (url.includes("api.notion.com")) {
      const want = body.filter.rich_text.equals;
      return reply({ results: Object.values(world.notion).filter((n) => n.orderNumber && (!want || n.orderNumber === want)).map(toPage), has_more: false });
    }
    if (url.endsWith("/payments/confirm")) {
      world.tossConfirms++;
      return reply({ status: "DONE", orderId: body.orderId, totalAmount: body.amount, paymentKey: body.paymentKey, method: "카드", approvedAt: new Date(now).toISOString() });
    }
    if (url.includes("api.tosspayments.com")) return reply({ status: world.tossDone ? "DONE" : "IN_PROGRESS", orderId: world.tossOrder });
    if (url.includes("api-alimtalk")) {
      world.sent.push(body.recipientList[0].templateParameter);
      return reply({ header: { isSuccessful: true }, message: { requestId: "r1" } });
    }
    throw new Error(`unexpected fetch ${url}`);
  };

  const env = { GOOGLE_CLIENT_EMAIL: "t", GOOGLE_PRIVATE_KEY: "t", GOOGLE_SHEETS_SPREADSHEET_ID: "t", GOOGLE_SHEETS_SHEET_NAME: RAW, TOSS_SECRET_KEY: "t", TOSS_CLIENT_KEY: "t", NHN_APPKEY: "t", NHN_SECRET_KEY: "t", NHN_SENDER_KEY: "t", NOTION_API_KEY: "t", NOTION_DATABASE_ID: "t", OPS_ALIMTALK_LIVE: "1" };
  const load = createLoader({
    globals: { Date: TestDate, fetch: fakeFetch, process: { env }, console: { log() {}, warn() {}, error() {}, info() {} }, setTimeout: (f) => setTimeout(f, 0) },
    stubs: {
      googleapis: { google: { auth: { GoogleAuth: class {} }, sheets: () => ({ spreadsheets }) } },
      "next/server": { NextResponse: { json: (body, o) => ({ body, status: o?.status || 200 }) } },
      "@/lib/schedules": { getClassSettingsFromNotion: async () => ({ thresholds: {}, waitlistClasses: [] }) },
      "@/app/actions/notion": {
        findCardOrderByTossOrderId: async (id) => Object.values(world.notion).find((n) => n.orderNumber === id) || { success: false },
        updatePaymentInNotion: async (u) => {
          const n = world.page(u.pageId);
          Object.assign(n, { cardMetaRaw: u.cardPaymentMeta, status: u.virtualAccountInfo, orderNumber: u.orderNumber, selectedClass: u.selectedClass, timeSlot: u.timeSlot, region: u.region });
          if (u.paymentStartedAt) n.paymentStartedAt = u.paymentStartedAt;
          return { success: true };
        },
      },
    },
  });
  world.load = load;
  world.post = (route, body) => load(`app/api/${route}/route.ts`).POST({ json: async () => body });

  // 실제 일정 구성이 바뀌어도 테스트가 유지되도록 테스트용 일정을 등록한다.
  const data = load("lib/class-schedule-data.ts");
  const base = data.CLASS_SCHEDULES.find((s) => s.id === 34);
  const fixture = (id, year, month, dateNum) => {
    const s = { ...base, id, year, month, dateNum, locationCode: "목동", location: "서울 목동 · 목동스포츠센터", specialClass: undefined };
    data.CLASS_SCHEDULES.push(s);
    return { ...s, iso: data.toClassScheduleIsoDate(s), key: (tail = "1부 특강 자유형") => `[${data.getClassScheduleLabel(s)}] ${tail}` };
  };
  world.data = data;
  world.v = load("lib/class-schedule-validation.ts");
  world.s27 = fixture(9001, 2027, 1, 17);
  world.s28 = fixture(9002, 2028, 1, 17); // 같은 지역·같은 월일, 다른 연도
  world.s28b = fixture(9003, 2028, 1, 9);
  return world;
}

const consent = (className) => ({ agreed: true, agreedAt: new Date(now).toISOString(), version: /진단/.test(className) ? "resistance-video-content-consent-v3" : "class-video-consent-v2", className });
const bankBody = (s, extra = {}) => ({ 접수일시: new Date(now + 9 * 3600000).toISOString().slice(0, 19).replace("T", " "), 신청번호: "WC-1", 이름: "테스트", 전화번호: "'01000000000", 클래스: "자유형", 회차: "1부", 레인: "미배정", 날짜: s.iso, 특강지역: s.location, 예약상태: "결제대기", classKey: s.key(), scheduleId: s.id, ...extra });
const cardBody = (s, extra = {}) => { const className = extra.className || s.key(); return { className, pageId: "p1", timeSlot: "1부 특강 (14:00 ~ 16:00)", region: "엉뚱한 지역", scheduleId: s.id, classDate: s.iso, paymentStartedAt: new Date(now).toISOString(), contentConsent: consent(className), ...extra }; };

async function payByCard(w, s, extra) {
  const created = await w.post("toss/create-class-test-order", cardBody(s, extra));
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const orderId = created.body.orderId;
  const confirmed = await w.post("toss/confirm", { paymentKey: "pk1", orderId, amount: created.body.amount });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  return w.load("lib/finalize-card-enrollment.ts").finalizeCardEnrollmentCore({ orderId, paymentKey: "pk1" });
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

for (const [applyOn, pick, year] of [["2026-12-20", "s27", 2027], ["2027-12-20", "s28b", 2028]]) {
  test(`${applyOn.slice(0, 4)}년 12월 → ${year}년 1월 수업 (카드·계좌이체·예약대기·Notion 복구)`, async () => {
    setNow(applyOn);
    const w = makeWorld(), s = w[pick];
    const paid = await payByCard(w, s);
    assert.equal(paid.enrollSaved, true);
    assert.equal(w.row(paid.orderId).날짜, s.iso);
    assert.equal(w.row(paid.orderId).특강지역, s.location);
    assert.equal(w.row(paid.orderId)["일정 ID"], String(s.id));
    assert.equal(w.row(paid.orderId)["신청 수업일"], s.iso);
    assert.equal((await w.post("sheets/append", bankBody(s))).status, 200);
    assert.equal((await w.post("sheets/append", bankBody(s, { 신청번호: "WC-2", 예약상태: "예약대기" }))).status, 200);
    assert.equal(w.row("WC-1").날짜, s.iso);
    assert.equal(w.row("WC-2").날짜, s.iso);
    assert.equal(w.load("lib/notion-sheet-sync.ts").guessClassDate(s.location, s.key()), s.iso);
  });
}

test("실제 사례 3건(부산 1/10, 은평 1/16, 송파 1/23)이 2027년으로 저장", () => {
  const { guessClassDate } = makeWorld().load("lib/notion-sheet-sync.ts");
  assert.equal(guessClassDate("", "[부산 1/10] 1부 특강 자유형"), "2027-01-10");
  assert.equal(guessClassDate("", "[은평 1/16] 1부 특강 평영"), "2027-01-16");
  assert.equal(guessClassDate("", "[송파 1/23] 1부 진단"), "2027-01-23");
  assert.equal(guessClassDate("서울 목동", "[목동 3/3] 1부 특강 자유형"), "");
});

test("특강·진단·훈련반 모두 같은 규칙으로 저장", async () => {
  setNow("2027-12-20");
  for (const [tail, label] of [["1부 특강 접영", "접영"], ["1부 진단", "진단"], ["1부 특강 훈련", "훈련"]]) {
    const w = makeWorld();
    const paid = await payByCard(w, w.s28b, { className: w.s28b.key(tail) });
    const r = w.row(paid.orderId);
    assert.deepEqual([r.클래스, r.회차, r.날짜, r.링크], [label, "1부", "2028-01-09", "1부-미배정-2028-01-09"]);
  }
});

test("같은 지역·같은 월일·다른 연도 수업 구분", async () => {
  setNow("2027-12-20");
  const w = makeWorld(), a = w.s27, b = w.s28;
  assert.notEqual(a.key(), b.key());
  const { opsRowToEnrollmentKey } = w.load("lib/ops-sheet-enrollment.ts");
  const sync = w.load("lib/notion-sheet-sync.ts");
  for (const s of [a, b]) {
    assert.equal(sync.guessClassDate("", s.key()), s.iso);
    const r = w.v.resolveRecordedSchedule({ classKey: s.key(), scheduleId: s.id });
    assert.equal(r.scheduleId, s.id);
    assert.equal(opsRowToEnrollmentKey({ gardenKey: w.v.buildCapacityKey(r) }), s.key());
    assert.equal(opsRowToEnrollmentKey({ date: s.iso, region: s.location, session: "1부", className: "자유형" }), s.key());
  }
  assert.equal(w.v.validateNewBooking({ classKey: b.key(), scheduleId: b.id, classDate: b.iso }).classDate, "2028-01-17");
  assert.equal(w.v.validateNewBooking({ classKey: a.key(), scheduleId: b.id }).code, "SCHEDULE_MISMATCH");
  assert.equal(w.v.validateNewBooking({ classKey: a.key() }).code, "SCHEDULE_IN_PAST");
  assert.equal(w.v.validateNewBooking({ classKey: b.key(), classDate: a.iso }).code, "SCHEDULE_DATE_MISMATCH");
});

test("잘못된 일정 입력 감지 및 관리자 기록", async () => {
  setNow("2026-12-20");
  const w = makeWorld(), s = w.s27;
  const cases = [
    [{ classKey: "[목동 3/3] 1부 특강 자유형" }, "SCHEDULE_NOT_FOUND"],
    [{ classKey: s.key(), scheduleId: 99999 }, "SCHEDULE_NOT_FOUND"],
    [{ classKey: s.key(), scheduleId: w.s28.id }, "SCHEDULE_MISMATCH"],
    [{ classKey: s.key(), classDate: "2026-01-17" }, "SCHEDULE_DATE_MISMATCH"],
    [{ classKey: s.key("1부 특강 수영") }, "SCHEDULE_INVALID_CLASS"],
    [{ classKey: "[송파 12/19] 1부 특강 자유형", classDate: "2026-12-19" }, "SCHEDULE_IN_PAST"],
  ];
  for (const [input, code] of cases) {
    const res = await w.post("schedules/validate", input);
    assert.equal(res.status, 400);
    assert.equal(res.body.code, code);
    const card = await w.post("toss/create-class-test-order", { className: input.classKey, pageId: "p1", scheduleId: input.scheduleId, classDate: input.classDate });
    assert.equal(card.body.code, code);
    const bank = await w.post("sheets/append", bankBody(s, { classKey: input.classKey, scheduleId: input.scheduleId, 날짜: input.classDate || s.iso }));
    assert.equal(bank.body.code, code);
  }
  assert.equal(w.book[RAW].length, 1);
  const audit = await w.load("lib/schedule-recovery.ts").auditSchedules();
  assert.ok(audit.blocked.some((b) => b.code === "SCHEDULE_NOT_FOUND"));
});

test("결제 승인 직전에 수업이 지나면 승인하지 않음", async () => {
  setNow("2027-01-17");
  const w = makeWorld();
  const { body } = await w.post("toss/create-class-test-order", cardBody(w.s27));
  setNow("2027-01-18");
  const res = await w.post("toss/confirm", { paymentKey: "pk1", orderId: body.orderId });
  assert.equal(res.body.code, "SCHEDULE_IN_PAST");
  assert.equal(w.tossConfirms, 0);
});

test("이미 결제된 건은 보존·오류 기록 후 재처리", async () => {
  setNow("2026-12-20");
  const w = makeWorld(), s = w.s27;
  const { body } = await w.post("toss/create-class-test-order", cardBody(s));
  await w.post("toss/confirm", { paymentKey: "pk1", orderId: body.orderId });
  const idx = w.data.CLASS_SCHEDULES.findIndex((x) => x.id === s.id);
  const [removed] = w.data.CLASS_SCHEDULES.splice(idx, 1);
  const paid = await w.load("lib/finalize-card-enrollment.ts").finalizeCardEnrollmentCore({ orderId: body.orderId, paymentKey: "pk1" });
  assert.equal(paid.enrollSaved, true);
  assert.ok(paid.scheduleError);
  assert.equal(w.row(body.orderId).예약상태, "결제완료");
  assert.equal(w.row(body.orderId).날짜, "");
  assert.equal(w.errors()[0].status, "미처리");
  const rec = w.load("lib/schedule-recovery.ts");
  assert.equal((await rec.auditSchedules()).issues.length, 1);
  await assert.rejects(rec.reprocessSchedule(body.orderId));
  w.data.CLASS_SCHEDULES.push(removed);
  assert.equal((await rec.reprocessSchedule(body.orderId)).changed, true);
  assert.equal(w.row(body.orderId).날짜, s.iso);
  assert.equal(w.row(body.orderId).예약상태, "결제완료");
  assert.equal(w.errors()[0].status, "처리완료");
  assert.equal((await rec.reprocessSchedule(body.orderId)).changed, false);
});

test("2026으로 잘못 저장된 기존 행 재처리, 정상 행은 그대로", async () => {
  setNow("2026-12-20");
  const w = makeWorld(), s = w.s27;
  Object.assign(w.page(), { orderNumber: "WC-9", selectedClass: s.key(), region: s.location, paymentStartedAt: "2026-12-10T03:00:00Z" });
  w.add({ 접수일시: "2026-12-10 12:00:00", 신청번호: "WC-9", 클래스: "자유형", 회차: "1부", 날짜: "2026-01-17", 특강지역: s.location, 예약상태: "결제완료" });
  w.add({ 접수일시: "2026-03-01 12:00:00", 신청번호: "OLD-1", 클래스: "자유형", 회차: "1부", 날짜: "2026-03-29", 특강지역: "서울 서초 인근" });
  w.add({ 접수일시: "2026-12-01 12:00:00", 신청번호: "WC-REG-1", 클래스: "4주 정규반", 특강지역: "4주 정규반" });
  const rec = w.load("lib/schedule-recovery.ts");
  assert.deepEqual(Array.from((await rec.auditSchedules()).issues, (i) => i.orderNumber), ["WC-9"]);
  await rec.reprocessSchedule("WC-9");
  assert.equal(w.row("WC-9").날짜, "2027-01-17");
  assert.equal((await rec.reprocessSchedule("OLD-1")).changed, false);
});

test("사전예약 신청·결제", async () => {
  setNow("2026-12-05");
  const w = makeWorld();
  const classKey = "[목동 1/24] 1부 특강 자유형";
  const body = { classId: 34, classKey, classDate: "2027-01-24", agreed: true, contentConsent: consent(classKey), form: { name: "테스트", phone: "01000000000", email: "", gender: "male", location: "", swimmingExperience: "1년", painAreas: [], message: "" } };
  assert.equal((await w.post("reservations/january", { ...body, classDate: "2026-01-24" })).body.code, "SCHEDULE_DATE_MISMATCH");
  const ok = await w.post("reservations/january", body);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const order = ok.body.orderNumber;
  assert.equal(w.row(order).날짜, "2027-01-24");
  assert.equal(w.row(order)["일정 ID"], "34");

  setNow("2026-12-13");
  const pay = w.load("lib/advance-reservation-pay.ts");
  const create = () => pay.createAdvanceReservationTossOrder({ orderNumber: order, phoneFull: "01000000000" });
  w.set(order, { 날짜: "2027-01-25" });
  assert.equal((await create()).code, "SCHEDULE_NOT_FOUND");
  w.set(order, { 날짜: "2027-01-24" });
  const created = await create();
  assert.equal(created.success, true, JSON.stringify(created));
  w.set(order, { 날짜: "2026-01-24" });
  assert.equal((await pay.confirmAdvanceReservationPayment({ paymentKey: "pk", tossOrderId: created.tossOrderId })).code, "SCHEDULE_IN_PAST");
  assert.equal(w.tossConfirms, 0);
  w.set(order, { 날짜: "2027-01-24" });
  const done = await pay.confirmAdvanceReservationPayment({ paymentKey: "pk", tossOrderId: created.tossOrderId });
  assert.equal(done.success, true, JSON.stringify(done));
  assert.equal(w.sent[0].특강일, "2027년 1월 24일");
});

test("예약대기 승격 검증", async () => {
  setNow("2026-12-20");
  const w = makeWorld(), s = w.s27;
  await w.post("sheets/append", bankBody(s, { 예약상태: "예약대기" }));
  w.set("WC-1", { 날짜: "2026-01-17" });
  w.set("WC-1", { 확정예약상태: "예약대기" }, OPS);
  const { updateOpsStatusByOrderNumber: upd } = w.load("lib/ops-admin/status-update.ts");
  const promote = () => upd({ orderNumber: "WC-1", patch: { confirmedStatus: "예약확정" }, actor: "t" });
  await assert.rejects(promote(), /예약대기 승격 불가/);
  w.set("WC-1", { 날짜: s.iso });
  assert.equal((await promote()).ok, true);
});

test("정원키·알림톡·확정 명단이 같은 일정 사용", async () => {
  setNow("2027-12-20");
  const w = makeWorld(), s = w.s28;
  await w.post("sheets/append", bankBody(s));
  w.set("WC-1", { 입금상태: "입금완료" }, OPS);
  const bank = w.load("lib/bank-transfer-confirmation.ts");
  const confirm = () => bank.processBankTransferConfirmation({ sheetName: OPS, rowNumber: 2 });
  w.set("WC-1", { 날짜: "2027-01-17" });
  assert.equal((await confirm()).sent, false);
  assert.equal(w.row("WC-1", OPS).입금상태, "입금완료");
  assert.equal(w.sent.length, 0);
  w.set("WC-1", { 날짜: s.iso });
  const res = await confirm();
  assert.equal(res.sent, true, JSON.stringify(res));
  const o = w.row("WC-1", OPS);
  assert.equal(o.정원키, w.v.buildCapacityKey(w.v.resolveRecordedSchedule({ classKey: s.key() })));
  const { applications } = await w.load("lib/ops-admin/source-data.ts").loadApplicantUniverse(true);
  const [r] = w.load("lib/ops-admin/engine/roster.ts").buildConfirmedRoster({ applications, center: s.location, date: s.iso });
  assert.deepEqual({ ...w.sent[0] }, { 고객명: r.name, 특강일: r.dateLabel, 장소: r.center, 클래스명: r.className, 타임: r.session });
  assert.equal(r.dateLabel, "2028년 1월 17일");

  const { sendOpsAlimtalkBatch } = w.load("lib/ops-admin/alimtalk-send.ts");
  const send = (dateLabel) => sendOpsAlimtalkBatch({ kind: "confirm", dryRun: false, actor: "t", items: [{ ...r, date: "", dateLabel }] });
  assert.equal((await send("2027년 1월 17일")).failCount, 1);
  assert.equal((await send(r.dateLabel)).successCount, 1);
  assert.equal(w.sent[1].특강일, "2028년 1월 17일");
  const { formatAlimtalkClassDateLabel: fmt } = w.load("lib/reservation-confirm-alimtalk.ts");
  assert.equal(fmt({ classDate: String(serial("2028-01-17")) }), "2028년 1월 17일");
  assert.throws(() => fmt({ selectedClass: "[목동 3/3] 1부 특강 자유형" }));
});

test("VIP 명단 연도 유지 및 오류 표시", async () => {
  setNow("2027-12-20");
  const w = makeWorld(), s = w.s28;
  const vip = { 접수일시: serial("2027-12-01"), 이름: "브이", 전화번호: "01011112222", 클래스: "자유형", "실제 클래스": "자유형", 회차: "1부", 날짜: serial(s.iso), 특강지역: s.location, 확정예약상태: "예약확정", 입금상태: "입금완료" };
  w.add(vip, VIP);
  w.add({ ...vip, 이름: "오류", 날짜: serial("2027-01-17") }, VIP);
  const { applications } = await w.load("lib/ops-admin/source-data.ts").loadApplicantUniverse(true);
  const roster = w.load("lib/ops-admin/engine/roster.ts").buildConfirmedRoster({ applications, center: s.location, date: s.iso });
  assert.deepEqual(Array.from(roster, (r) => r.name), ["브이"]);
  const { issues } = await w.load("lib/schedule-recovery.ts").auditSchedules();
  assert.deepEqual(Array.from(issues, (i) => [i.name, i.code]), [["오류", "SCHEDULE_IN_PAST"]]);
});

test("3주 정규 과정 일정 검증", () => {
  const t = makeWorld().load("lib/three-week/schedule-options.ts");
  const at = new Date("2027-12-20T03:00:00Z");
  const slot = t.buildThreeWeekSlotOptions(4, at).find((o) => o.week1.startsWith("2028-01"));
  const input = { week1: slot.week1, week2: slot.week2, week3: slot.week3, slotWeek1Dates: [slot.week1], now: at };
  assert.equal(t.checkThreeWeekPaymentSchedule(input), null);
  assert.equal(t.checkThreeWeekPaymentSchedule({ ...input, week1: "" }).code, "SCHEDULE_NOT_FOUND");
  assert.equal(t.checkThreeWeekPaymentSchedule({ ...input, slotWeek1Dates: [] }).code, "SCHEDULE_DATE_MISMATCH");
  assert.equal(t.checkThreeWeekPaymentSchedule({ ...input, now: new Date("2028-03-01") }).code, "SCHEDULE_IN_PAST");
});

test("등록된 일정 ID가 고유하고 운영 중인 모든 클래스가 통과", () => {
  const load = createLoader({ globals: { console: { log() {}, warn() {}, error() {} } } });
  const d = load("lib/class-schedule-data.ts"), v = load("lib/class-schedule-validation.ts");
  const ids = d.CLASS_SCHEDULES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [key, cap] of Object.entries(d.DEFAULT_CAPACITY_BY_CLASS)) {
    const found = d.resolveClassScheduleFromEnrollmentKey(key);
    if (!cap || !found || found.isoDate < "2027-01-01") continue;
    const r = v.validateNewBooking({ classKey: key, scheduleId: found.schedule.id, classDate: found.isoDate, now: Date.parse("2026-12-01") });
    assert.equal(r.ok, true, `${key}: ${r.detail}`);
  }
});

(async () => {
  let failed = 0;
  for (const t of tests) {
    try { await t.fn(); console.log(`PASS  ${t.name}`); }
    catch (e) { failed++; console.log(`FAIL  ${t.name}\n${e.stack}`); }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
