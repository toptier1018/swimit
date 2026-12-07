# 스윔잇 내부 운영 관리 (`/ops`)

센터·기간을 골라 손익·수강자·사전예약·코치용·알림톡 명단을 조회하고
엑셀/CSV로 내려받는 내부 화면입니다. **원본 Google Sheets는 읽기만** 합니다.

## URL

- 로컬: `/ops`
- 배포: `https://swimit.vercel.app/ops`

## 스프레드시트

- ID: `1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI` (`GOOGLE_SHEETS_SPREADSHEET_ID`)
- 인증: `GOOGLE_CLIENT_EMAIL` + `GOOGLE_PRIVATE_KEY` (서버 전용)

## 관리자 로그인

- 허용 이메일: `toptier1018@gmail.com` (`OPS_ADMIN_EMAIL`로 변경 가능)
- Supabase 이메일 OTP (`NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY`)
- `/api/ops/query`, `/api/ops/download` 도 세션 쿠키 검증

### 로컬에서 로그인 오류가 날 때

Next.js는 `.env.vercel.local`을 자동으로 읽지 않습니다.
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` 를 `.env.local`에 넣은 뒤
개발 서버를 **다시 시작**하세요.

```bash
npx tsx ./scripts/make-ops-env-local.mts
pnpm run dev
```

배포 사이트(`https://swimit.vercel.app/ops`)는 Vercel 환경변수가 이미 연결되어 있습니다.

## 메뉴

1. 손익관리 — `특강·진단 손익관리` (시트 계산값 그대로, 센터 합계와 프로그램 행 중복 합산 안 함)
2. 수강자 — `스윔잇 수강자` + `스윔잇 수강자 운영` (신청번호 연결, 운영 상태 우선)
3. 사전예약 — `월별 사전예약 문자명단` (취소 제외, G2 대상 월)
4. 코치용 — `코치용 명단` (코치 열 없으면 미배정)
5. 알림톡 명단 — 센터별 `예약확정알림톡*` 탭 (조회·다운로드만, 발송/상태 변경 없음)

## 캐시

약 60초 메모리 캐시. 화면의 **새로고침**으로 강제 재조회.

## 시트 매핑

`lib/ops-admin/mapping.ts` 의 `discoverCenterSheets` 가
`확정 수강자` / `예약확정알림톡*` 탭을 자동 탐색합니다.
