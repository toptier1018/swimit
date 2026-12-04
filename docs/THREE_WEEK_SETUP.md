# 코치별 3주 집중 과정 — 연결 체크리스트

## 데이터 저장소 (필수)

현재 운영 연결(2026-03-04 결제 오픈 기준):
- 프로젝트: Vercel 연결 `swimit-three-week` / ref `esvhydtxnvyqqoamddkh`
- 테이블: `public.tw3_*` (`supabase/migrations/20260304_tw3_public_tables.sql`)
- 환경변수 `THREE_WEEK_SUPABASE_PROJECT_REF=esvhydtxnvyqqoamddkh`

원래 목표였던 `swimit_schedule`(ezksfg…) 접근 키가 없어, 결제 오픈을 위해
연결된 프로젝트에 `tw3_*` 테이블을 만들고 사용 중입니다.
나중에 swimit_schedule로 옮기려면 `THREE_WEEK_SUPABASE_*` 만 바꾸면 됩니다.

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
