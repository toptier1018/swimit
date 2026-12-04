# 코치별 3주 집중 과정 — 연결 체크리스트

## 데이터 저장소 (필수)

- 프로젝트: `swimit_schedule` / ref `ezksfgpjgmtlehfsuiva`
- 스키마: `three_week`
- SQL: `supabase/migrations/20260304_three_week_schema.sql`

Vercel에 연결된 `swimit-three-week`(esvhyd…) 프로젝트에는 **신청 데이터를 저장하지 않습니다.**
기존 연결 설정은 삭제하지 말고, 아래 전용 환경변수를 추가하세요.

```
THREE_WEEK_SUPABASE_URL=https://ezksfgpjgmtlehfsuiva.supabase.co
THREE_WEEK_SUPABASE_ANON_KEY=...
THREE_WEEK_SUPABASE_SERVICE_ROLE_KEY=...
THREE_WEEK_SUPABASE_PROJECT_REF=ezksfgpjgmtlehfsuiva
NEXT_PUBLIC_THREE_WEEK_SUPABASE_URL=https://ezksfgpjgmtlehfsuiva.supabase.co
NEXT_PUBLIC_THREE_WEEK_SUPABASE_ANON_KEY=...
```

Supabase Dashboard → Settings → API → Exposed schemas 에 `three_week` 추가.

Auth → 이메일 OTP 활성화, 사이트 URL에 `https://swimit.vercel.app` 허용.
관리자: `toptier1018@gmail.com`

## Google Sheet

스프레드시트: `1CGfA4dXFLW1D1MY546cDWhvR_L2SSxyhUwCkvAplC2M`
서비스 계정 `GOOGLE_CLIENT_EMAIL` 에 편집 권한 공유 필요.
탭명 기본값: `3주집중과정` (`THREE_WEEK_GOOGLE_SHEETS_TAB`)

기존 `스윔잇 특강 수강자` 시트는 변경하지 않음.

## 결제 (테스트만 기본)

```
THREE_WEEK_TOSS_CLIENT_KEY=test_ck_...
THREE_WEEK_TOSS_SECRET_KEY=test_sk_...
THREE_WEEK_PAYMENTS_ENABLED=true
```

라이브 키는 `THREE_WEEK_ALLOW_LIVE_PAYMENTS=true` 없이는 차단됩니다.

## Cron

`THREE_WEEK_CRON_SECRET` 또는 `CRON_SECRET` 설정.
매일 `/api/3week/cron/refunds` 실행 (vercel.json).

## 페이지

- 고객: `/3week`
- 관리자: `/3week/admin`
