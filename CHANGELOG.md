# 변경 기록

## v1.4.30 · 2026-12-22

- 기존 v1.4.29 기능·UI 34차 유지, 공개 정적 파일 gzip/immutable 및 신규 버전 캐시 키. 인증/API/첨부/SSE는 `no-store` 유지.
- 역할별 요청 목록의 SQL 일괄 조회 및 중복 메모리 제거, 공유 SQLite 변경 감시와 per-stream 권한·만료·cursor 검증, 오류 시 polling fallback.
- 대화·첨부·협업 이력 및 접수일 조회 인덱스 추가. 이전 가상 DB 내용·무결성 보존 검증.
- 기존 22개 서버 테스트, UI 이벤트, 실제 HTTP SSE와 합성 성능·이관 테스트 통과. 운영 배포 및 실제 운영 부하·기기 전수 검증 미실시.
- [성능 검증 및 인수](runtime/PERFORMANCE.md) · [기존 v1.4.29 기준 소스](https://github.com/HJunsField/itoc/tree/fcc8dffc54bf052a00875e563d8be3cbe3259e02). 이전 승인 화면 원본과 독립 시안 유지.

## v1.4.29 및 이전

[실행판 README의 버전 이력](runtime/README.md)에 보존했다.
