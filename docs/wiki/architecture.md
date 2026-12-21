---
title: 구조와 수정 시작점
type: architecture
scope: itoc
---

# 구조와 수정 시작점

```text
직원 브라우저 /                인프라팀 브라우저 /staff
         │                              │
         └────── HTTP API · 변경 알림 ──┘
                           │
                      FastAPI 서버
                           │
            권한·세션 · 티켓 로직 · Excel
                           │
                         SQLite
```

| 경로 | 변경할 때 찾는 것 |
| --- | --- |
| [runtime/app.py](../../runtime/app.py) | 티켓·배정·피드백·메시지·역할 검증, 상태 전환, 실제 DB·Excel |
| [runtime/platform_api.py](../../runtime/platform_api.py) | FastAPI와 앱의 HTTP 처리, 버전이 붙은 정적 파일 연결 |
| [runtime/web/app.js](../../runtime/web/app.js) | 메뉴와 역할별 화면, 요청 목록, 프로필, 채팅·사진 상호작용, 실제 API 호출 |
| [runtime/web/style.css](../../runtime/web/style.css) · [hsf.js](../../runtime/web/hsf.js) | Classic·Ember, 라이트·다크, 모바일 배치와 메뉴 셸 |
| [previews/](../../previews/README.md) | 서버 없이 열어 디자인과 동선을 비교하는 가상 데이터 HTML |

## 바꾸면 안 되는 경계

- 프론트엔드의 숨김만으로 보호가 끝나지 않는다. 직원·담당자·팀장 권한과 첨부 접근은 서버에서 다시 검사한다.
- 직원 화면에 줄 데이터와 인프라팀 기록을 따로 만들고, 내부 피드백은 직원 응답에 섞지 않는다. 실적을 만들기 위해 전체 채팅을 직원 응답으로 보내지 않는다.
- 가상 API는 시안 안에만 둔다. 실행판은 실제 API와 SQLite를 쓰며, 운영 DB·인증정보·첨부는 Git에서 관리하지 않는다.
- 로컬 디버깅 중에도 샘플 데이터만 사용한다. 운영 배포는 별도 권한 검증·HTTPS·백업 정책을 거쳐야 한다.

## 새 PC에서 이어받기

GitHub에서 보는 것만 필요하면 로그인해서 ZIP을 받는다. 계속 수정하고 변경 이력을 남기려면 로컬에 clone한다. 기존 가상환경·데이터베이스·운영 설정은 별도로 준비한다. 새 머신에서 동작할 것을 확인하기 전에는 이전 머신의 자료를 정리하지 않는다.
