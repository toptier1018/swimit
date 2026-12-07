# 스윔잇 내부 운영 관리 (`/ops`)

시트에 걸린 수식(명단 추출·상태·손익)을 **사이트에서 같은 규칙으로 계산**하는 내부 화면입니다.
단순 시트 뷰어가 아닙니다.

## URL

- 로컬: `/ops`
- 배포: `https://swimit.vercel.app/ops`

## 로그인

- `OPS_ADMIN_PASSWORD` (서버 환경변수) 필수
- 세션 쿠키 12시간
- 조회·다운로드·상태변경·발송 API 모두 서버에서 권한 확인

## 스프레드시트

- ID: `1lAgHymKYUKOnxd4q4ZmhppfPVNFfDyt2_uc4bFYqsbI`
- 인증: `GOOGLE_CLIENT_EMAIL` + `GOOGLE_PRIVATE_KEY` (서버 전용)
- 원본은 Google Sheets. 사이트 변경은 운영 입력 열·무료초대 칸에만 반영

## 메뉴

1. 손익·매출 — 입력칸 + 확정·입금 명단으로 **재계산**
2. 기간 매출 — 수업일 범위, 특강/진단/총매출, 실구매 건수
3. 수강자 운영 — 신청번호 연결, 상태 변경(이력)
4. 확정 수강자 — R=예약확정 & S=입금완료 (+VIP)
5. 사전예약 — 월 선택, 취소 제외, 고객수/신청건수 구분
6. 코치용 명단 — 날짜·타임·클래스, 결제정보 제외
7. 알림톡 — 확정/대기/발송완료/실패 대상 (기본 dry-run)

## 알림톡 주의

- Sheets API로 T열만 바꿔도 Apps Script onEdit은 실행되지 않음
- 발송은 `/api/ops/alimtalk/send` 로만. 기본 dry-run
- 실발송: `OPS_ALIMTALK_LIVE=1` + 요청 `live:true` + 성공 시에만 마지막알림 갱신
- 개발·검증 중 실제 고객 발송 금지

## 검증

```bash
pnpm exec tsx scripts/verify-ops-engine.mts
```

체크리스트: `docs/OPS_ENGINE_CHECKLIST.md`
