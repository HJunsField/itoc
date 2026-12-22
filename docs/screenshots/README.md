# 실행판 화면 캡처

[업무 흐름과 주요 기능](../../README.md#업무-흐름) · [같은 티켓을 직접 재현하기](../demo-walkthrough.md)

## 기준 화면 원본 · v1.4.29

| 화면 | 뷰포트 | 원본 |
| --- | --- | --- |
| [직원 접수 · Classic 라이트](walkthrough/employee-form.webp) | 1440 × 860 | 2880 × 1720 |
| [요청 센터 · Classic 라이트](walkthrough/classic-board.webp) | 1440 × 900 | 2880 × 1800 |
| [PC 1:1 처리 화면 · Ember 라이트](walkthrough/02-processing.webp) | 1440 × 900 | 2880 × 1800 |
| [모바일 직원 조회 · Classic 라이트](walkthrough/01-received.webp) · [협업 내역 · Ember 라이트](walkthrough/03-feedback-history.webp) · [직원 종결 · Classic 라이트](walkthrough/04-closed.webp) | 390 × 844 | 780 × 1688 |

v1.4.30은 기존 화면을 보존한 백엔드/전송 성능 개선판이다. 아래 그림은 이전 v1.4.29 원본이며 v1.4.30의 새 브라우저 캡처가 아니다.

기준 화면은 실제 로컬 실행판을 WebKit에서 2×로 렌더링한 캡처다. WebP는 무손실로 저장했으며, 이미지 전체를 보려면 해당 링크를 연다. 촬영용 브라우저에서 뷰포트를 좁힌 것이며 실제 휴대폰 전수 검증을 의미하지 않는다.

## 추가 기능과 테마 · v1.4.29

동일한 실행판 소스로 새 가상 데이터 환경을 열어, 팀장 계정으로 접수부터 종결과 보고서 생성까지 진행한 뒤 추가 캡처했다. 기존 연속 화면과 촬영 시각·실적 숫자는 다를 수 있다. UI는 수정하지 않았다.

| 화면 | 뷰포트 | 원본 |
| --- | --- | --- |
| [IP 대장·위치맵](gallery/ip-map.webp) · [팀 실적](gallery/metrics.webp) | 1440 × 900 | 2880 × 1800 |
| [보고서](gallery/reports.webp) · [운영 이력](gallery/operations.webp) | 1440 × 900 | 2880 × 1800 |
| [Classic 다크](gallery/classic-dark.webp) · [Ember 다크](gallery/ember-dark.webp) | 1440 × 900 | 2880 × 1800 |
| [Classic 모바일 요청 센터](gallery/mobile-classic.webp) | 390 × 844 | 780 × 1688 |

추가 7장도 WebKit에서 2× 렌더링 후 무손실 WebP로 저장했다. 화면은 가상 데이터로 실행한 실제 앱이며, 캡처는 실기기 동작이나 운영 배포 검증을 대신하지 않는다.

## 이전 비교용 캡처 · v1.4.28

아래 네 장은 v1.4.28을 WebKit 브라우저에서 1×로 열어 캡처한 이전 참고 화면이다. 직원·담당자·부서·IP·요청 텍스트는 데모용 가상 값이다. 내부 가이드·운영 DB·실제 사용자의 기록은 쓰지 않았다.

| 화면 | 뷰포트 | 눈여겨볼 곳 |
| --- | --- | --- |
| [PC 요청 센터](pc-request-center.webp) | 1440 × 900 | Classic 라이트 상태 카드, 이슈·검색·내 담당 필터, 요청 상세와 1:1 진입 |
| [PC 1:1 대화](pc-chat.webp) | 1440 × 900 | Ember 라이트 처리 기록과 내부 피드백, 대화창의 처리 동작 |
| [모바일 협업 센터](mobile-collaboration.webp) | 390 × 844 | 왼쪽 상단 티켓 홈, Ember의 하단 메뉴, 요청 완료 뒤 남은 피드백 이력 |
| [직원 접수](pc-employee-intake.webp) | 1440 × 900 | 로그인 없이 이름·부서·내용을 입력하고 사진을 첨부해 접수하는 화면 |

모바일 화면은 좁은 뷰포트로 렌더링한 것이다. 실제 Android·iOS의 터치와 키보드 동작을 이 캡처만으로 검증했다고 보지 않는다.
