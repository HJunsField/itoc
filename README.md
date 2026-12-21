# ITOC · 사내 IT 지원 센터

프린터가 멈추거나 계정에 로그인이 안 될 때, 직원은 로그인 없이 요청과 사진을 남긴다. 인프라팀은 같은 티켓에서 담당자를 정하고, 직원과 대화하고, 동료에게 내부 피드백을 요청하고, 조치 결과까지 기록한다. **직원에게 보여줄 대화와 팀 내부에서 볼 처리 기록을 분리**한 것이 핵심이다.

## 화면 미리보기

**PC · 요청 센터 (Classic)**
상태를 눌러 목록을 바꾸고, 오른쪽에서 요청 내용을 확인한다.

![ITOC PC 요청 센터: 상태 필터, 요청 목록, 선택한 티켓 상세](docs/screenshots/pc-request-center.webp)

| PC · 1:1 대화와 내부 피드백 | 모바일 · Ember 협업 센터 |
| --- | --- |
| ![PC 1:1 대화에서 직원 메시지와 내부 피드백을 분리해 표시](docs/screenshots/pc-chat.webp) | <img src="docs/screenshots/mobile-collaboration.webp" width="300" alt="모바일 Ember 협업 센터: 왼쪽 상단 티켓 홈, 열린 요청과 완료 후 남은 답변 이력"> |

[직원 접수 화면 캡처](docs/screenshots/pc-employee-intake.webp) · [캡처 조건과 각 화면에서 볼 것](docs/screenshots/README.md)

[PC 34차 HTML](previews/pc-34.html) · [모바일 34차 HTML](previews/mobile-34.html) · [시안과 실행판의 차이](previews/README.md)

## 어떤 일을 처리하나

| 화면 | 할 수 있는 일 |
| --- | --- |
| 직원 접수 | 로그인 없이 접수·사진 첨부, 기존 요청 조회, 1:1 대화, 조치 확인·추가 확인 요청 |
| 요청 센터 | 상태 카드와 이슈 유형·담당 필터로 티켓 찾기, 배정, 1:1 대화 및 사진 확대, 완료 처리 |
| 협업 센터 | 동료 요청을 열어 1:1 안에서 내부 답변 작성. 완료 뒤 활성 요청에서는 빠지지만 이력은 남음 |
| IP 대장 · 위치맵 | 이름·부서·IP로 자산과 좌석 찾기. IP가 맞지 않아도 직원 접수를 막지 않음 |
| 팀 실적 · 보고서 | 날짜 범위 집계, 담당자별 관련 티켓, 팀 실적·업무 상세·피드백 상세 Excel, 보고서 검토 |
| 운영 이력 | 팀장이 배정·완료·분류·보고서 등 작업 이력 확인 |

**처리 예시:** 직원이 사진을 첨부해 프린터 고장을 접수 → 담당자가 티켓을 맡아 사진을 보며 대화 → 필요하면 동료에게 피드백 요청 → 조치 결과를 적고 완료 → 직원이 확인하거나, 확인 대기 진입 1시간 뒤 자동 종결.

## 로컬에서 실행

현재 기준은 **v1.4.28**. FastAPI, SQLite, HTML/CSS/JavaScript로 동작한다. Windows는 `runtime/run-demo-windows.bat`를 실행한다. Ubuntu/macOS는 [실행판 안내](runtime/README.md)를 따라가면 된다.

```bash
cd runtime
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python app.py --demo
```

[직원 화면](http://127.0.0.1:8765/) · [인프라팀 화면](http://127.0.0.1:8765/staff). 인프라팀 데모 계정은 팀장 `lead`, 담당자 `min`·`ji`. 공통 비밀번호 `demo-ticket-1`은 **로컬 데모 전용**이다. 직원과 인프라팀을 서로 다른 브라우저 프로필이나 일반·시크릿 창에 띄우면 동시 흐름을 보기 쉽다.

## 처음 보는 사람을 위한 문서

- [업무 흐름과 권한](docs/wiki/product-baseline.md): 상태 전환, 직원·담당자·팀장의 구분
- [설계 결정](docs/wiki/design-decisions.md): 덜어낸 UI와 남긴 기능, 결정 이유
- [작업 스타일](docs/wiki/work-style.md): 호준이 검토할 때 보는 기준, 먼저 물어야 할 것
- [구조와 인수 가이드](docs/wiki/architecture.md): 실제 서버와 시안의 차이, 코드 시작점
- [검증과 남은 확인](docs/wiki/handoff-and-verification.md): 테스트 기록과 운영 반영 전 확인
- [LLM 위키 인덱스](docs/wiki/INDEX.md): 다음 작업에 어떤 문서를 먼저 읽어야 하는지

이 저장소는 로컬 실행판과 별도 시안을 보관한다. 운영 서버는 배포하지 않았으며, 실제 DB·첨부·운영 설정·내부 참고자료는 포함하지 않는다.
