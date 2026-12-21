# 실행판 화면 캡처

[캡처별 위키 설명과 설계 결정](../wiki/screen-evidence.md) · [같은 티켓을 직접 재현하기](../demo-walkthrough.md)

## 현재 화면 · v1.4.29

| 화면 | 뷰포트 | 원본 |
| --- | --- | --- |
| [직원 접수 · Classic 라이트](walkthrough/employee-form.webp) | 1440 × 860 | 2880 × 1720 |
| [요청 센터 · Classic 라이트](walkthrough/classic-board.webp) | 1440 × 900 | 2880 × 1800 |
| [PC 1:1 처리 화면 · Ember 라이트](walkthrough/02-processing.webp) | 1440 × 900 | 2880 × 1800 |
| [모바일 직원 조회 · Classic 라이트](walkthrough/01-received.webp) · [협업 내역 · Ember 라이트](walkthrough/03-feedback-history.webp) · [직원 종결 · Classic 라이트](walkthrough/04-closed.webp) | 390 × 844 | 780 × 1688 |

현재 화면은 실제 로컬 실행판을 WebKit에서 2×로 렌더링한 캡처다. WebP는 무손실로 저장했으며, 이미지 전체를 보려면 해당 링크를 연다. 촬영용 브라우저에서 뷰포트를 좁힌 것이며 실제 휴대폰 전수 검증을 의미하지 않는다.

## 이전 비교용 캡처 · v1.4.28

아래 네 장은 v1.4.28을 WebKit 브라우저에서 1×로 열어 캡처한 이전 참고 화면이다. 직원·담당자·부서·IP·요청 텍스트는 데모용 가상 값이다. 내부 가이드·운영 DB·실제 사용자의 기록은 쓰지 않았다.

| 화면 | 뷰포트 | 눈여겨볼 곳 |
| --- | --- | --- |
| [PC 요청 센터](pc-request-center.webp) | 1440 × 900 | Classic 라이트 상태 카드, 이슈·검색·내 담당 필터, 요청 상세와 1:1 진입 |
| [PC 1:1 대화](pc-chat.webp) | 1440 × 900 | Ember 라이트 처리 기록과 내부 피드백, 대화창의 처리 동작 |
| [모바일 협업 센터](mobile-collaboration.webp) | 390 × 844 | 왼쪽 상단 티켓 홈, Ember의 하단 메뉴, 요청 완료 뒤 남은 피드백 이력 |
| [직원 접수](pc-employee-intake.webp) | 1440 × 900 | 로그인 없이 이름·부서·내용을 입력하고 사진을 첨부해 접수하는 화면 |

모바일 화면은 좁은 뷰포트로 렌더링한 것이다. 실제 Android·iOS의 터치와 키보드 동작을 이 캡처만으로 검증했다고 보지 않는다.
