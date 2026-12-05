# 코치별 3주 집중 과정 — 연결 체크리스트

## 운영 흐름 (2026-03-05~)

1. 고객 **무료 사전 신청** (`/3week`) — Toss 결제 없음
2. 운영자: 같은 코치·센터·3주 일정 묶음 집계 (`/3week/admin`)
3. 신청자 5명 이상 → **개설 검토 가능** (아직 개설 아님)
4. 코치 가능 + 센터 1레인 대관(1·2·3주) 확인 후 **결제 안내**
5. 고객 결제 (`/3week/pay?applicationId=…`) → 상태 `결제 완료 · 개설 대기`
6. **실제 결제자 5명 이상** + 코치·3주 대관 확인 + 운영자 승인 → 개설 확정
7. 결제 마감일 미달·개설 실패 시 전액 환불 (Toss 취소 확인 후 완료)

기존 즉시결제 건(`refund_policy=legacy_60_days`)은 결제일 기준 60일 규칙을 유지합니다.

## 데이터 저장소

현재 운영 연결:
- 프로젝트: Vercel 연결 `swimit-three-week` / ref `esvhydtxnvyqqoamddkh`
- 테이블: `public.tw3_*`
  - `20260304_tw3_public_tables.sql`
  - `20260305_tw3_free_preapply.sql` (무료신청 상태·마감일·후보반)
- 환경변수 `THREE_WEEK_SUPABASE_PROJECT_REF=esvhydtxnvyqqoamddkh`

원래 목표였던 `swimit_schedule`(ezksfg…) 접근 키가 없어 위 프로젝트에 `tw3_*` 를 사용 중입니다.

Auth → 이메일 OTP 활성화, 사이트 URL에 `https://swimit.vercel.app` 허용.
관리자: `toptier1018@gmail.com` (서버에서 세션·이메일 검증)

## Google Sheet

스프레드시트: `1CGfA4dXFLW1D1MY546cDWhvR_L2SSxyhUwCkvAplC2M`
서비스 계정 `GOOGLE_CLIENT_EMAIL` 에 편집 권한 공유 필요.
탭: `신청결제` / `운영기준` (`THREE_WEEK_GOOGLE_SHEETS_TAB` 기본 `신청결제`)

기존 `스윔잇 특강 수강자` 시트는 변경하지 않음.
정원·중복 방지는 DB(`tw3_approve_course` advisory lock) 기준.

## 결제

무료 신청과 결제는 분리됩니다.

```
THREE_WEEK_APPLICATIONS_ENABLED=true   # 기본 true (false면 신청 중단)
THREE_WEEK_TOSS_CLIENT_KEY=test_ck_...
THREE_WEEK_TOSS_SECRET_KEY=test_sk_...
THREE_WEEK_PAYMENTS_ENABLED=true       # 결제 안내 후 Toss 시작에 필요
```

- `/api/3week/create-order` (즉시결제) → 410 Disabled
- `/api/3week/pay/start` → `payment_invited` / `pending_payment` 만 허용
- 라이브 키는 `THREE_WEEK_ALLOW_LIVE_PAYMENTS=true` 없이는 차단

## 알림톡

특강 예약확정 알림톡 경로에서 `TW3-` 주문은 제외됨 (`app/api/toss/webhook`).
3주 전용 결제/환불 알림 템플릿은 아직 미연결 — 관리자 결제링크 수동 안내.

## Cron

`THREE_WEEK_CRON_SECRET` 또는 `CRON_SECRET` 설정.
매일 `/api/3week/cron/refunds` 실행 (vercel.json).

## 페이지

- 고객 사전신청: `/3week`
- 신청 완료: `/3week/done`
- 결제 안내: `/3week/pay`
- 결제 성공: `/3week/success`
- 관리자: `/3week/admin`
