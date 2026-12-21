# ITOC · 사내 IT 지원 센터

**직원은 로그인 없이 요청하고, 인프라팀은 배정부터 종결까지 한 티켓에서 처리한다.**

요청이 채팅이나 구두로 흩어지면 담당자, 조치 내용, 끝났는지 여부를 다시 확인하게 된다. 그렇다고 직원에게 팀 내부 기록까지 보여줄 수는 없다. ITOC는 **직원이 보는 대화**와 **인프라팀의 처리·협업 기록**을 나누면서, 두 흐름을 같은 요청 번호로 이어준다.

[한 티켓의 흐름](#한-티켓이-처리되는-과정) · [3분 로컬 실행](#로컬에서-실행) · [검증 범위](#검증한-것과-하지-않은-것) · [설계 위키](docs/wiki/INDEX.md) · [화면과 위키 대조](docs/wiki/screen-evidence.md)

> **로컬 실행판 v1.4.29** · FastAPI / SQLite / HTML·CSS·JavaScript · 운영 배포 아님

[![요청 센터 PC 화면: 상태 카드, 목록과 프린터 티켓 상세](docs/screenshots/walkthrough/classic-board.webp)](docs/screenshots/walkthrough/classic-board.webp)

**직원 화면도 Classic 라이트와 같은 배색**을 쓴다. 인프라팀은 Classic·Ember와 라이트·다크를 선택할 수 있지만, 직원 화면은 고정된 밝은 톤으로 접수와 조회에 집중한다. [직원 접수 화면 원본](docs/screenshots/walkthrough/employee-form.webp)

## 한 티켓이 처리되는 과정

프린터 요청 **IT-0008**을 v1.4.29 데모에서 접수부터 종결까지 진행한 화면이다. 예시 데이터만 사용했다. 이미지를 누르면 2배 해상도의 원본을 열 수 있다.

### 01 · 접수 직후, 직원이 내 요청을 확인

직원은 로그인하지 않고 상황과 사진을 남긴다. 접수된 티켓은 같은 브라우저에서 다시 볼 수 있고, 다른 브라우저에서는 요청 번호와 확인 코드로 조회한다. IP 대장에 등록되지 않아도 접수를 막지 않는다.

[<img src="docs/screenshots/walkthrough/01-received.webp" width="300" alt="모바일 직원 화면: 미배정 요청과 첨부 사진">](docs/screenshots/walkthrough/01-received.webp)

*캡처: 모바일 직원 화면 · Classic 라이트 · 접수 후 미배정 상세. [제출 전 접수 폼](docs/screenshots/walkthrough/employee-form.webp)*

### 02 · 담당자가 같은 티켓에서 문제를 확인

담당팀은 요청을 배정하고 사진을 보면서 직원과 메시지를 주고받는다. 도움이 필요하면 같은 1:1 창에서 동료에게 확인을 요청한다. 동료 답변은 **피드백 답변(내부)**으로 남고, 일반 직원에게는 보이지 않는다.

[![PC에서 프린터 첨부, 직원용 메시지와 동료의 내부 답변이 구분되어 보이는 화면](docs/screenshots/walkthrough/02-processing.webp)](docs/screenshots/walkthrough/02-processing.webp)

*캡처: PC 인프라팀 화면 · Ember 라이트 · 피드백이 열린 뒤의 1:1.*

### 03 · 완료는 직원에게, 해결 과정은 팀에

담당자가 조치 결과를 남기면 티켓은 직원 확인 대기로 넘어간다. 협업의 활성 목록에서는 빠지지만 답변은 모바일 협업 내역과 팀 실적에 남는다. 직원은 공개 대화와 조치 결과를 보고 확인한다. 직원이 확인하지 않으면 확인 대기에 들어간 뒤 1시간을 기준으로 자동 종결한다.

**왼쪽: 인프라팀 · Ember 라이트**, 완료 뒤 협업 내역. **오른쪽: 직원 · Classic 라이트**, 직원이 직접 확인한 종결. 자동 종결 화면은 아니다.

<p>
  <a href="docs/screenshots/walkthrough/03-feedback-history.webp"><img src="docs/screenshots/walkthrough/03-feedback-history.webp" width="270" alt="인프라팀: 활성 요청은 사라지고 같은 티켓의 답변이 이력에 남음"></a>
  <a href="docs/screenshots/walkthrough/04-closed.webp"><img src="docs/screenshots/walkthrough/04-closed.webp" width="270" alt="직원: 조치 결과를 확인해 종결했으며 내부 답변은 보이지 않음"></a>
</p>

[화면 전체 보기](docs/screenshots/README.md) · [직접 따라 할 수 있는 재현 순서](docs/demo-walkthrough.md)

## 제품에서 중요하게 본 세 가지

| 판단 | 화면과 코드에 반영한 방법 |
| --- | --- |
| 직원의 접수는 가볍게, 운영 권한은 나눠서 | 직원과 인프라팀의 입구를 분리했다. 사진·내부 피드백·팀장 기능은 버튼 표시만이 아니라 서버에서 권한을 확인한다. |
| 완료해서 목록이 비어도, 해온 일은 잃지 않게 | 활성 피드백 요청은 완료와 함께 닫히지만, 답변은 작성자 기준으로 이력과 Excel에 남는다. 처리 완료와 직원 확인 종결도 다른 상태로 센다. |
| PC와 모바일에서 같은 일을 다른 배치로 | PC는 요청 목록과 상세를 나란히, 모바일 Ember는 하단 메뉴와 상단 홈을 둔다. 대화와 첨부의 흐름을 끊지 않고, 자주 쓰는 버튼부터 손이 닿게 배치했다. |

추가로 IP 대장·위치맵에서 장비와 좌석을 찾고, 팀 실적에서 담당자별 관련 티켓을 확인할 수 있다. 다운로드하는 팀 실적 Excel은 **팀 실적 / 업무 처리 상세 / 피드백 상세**로 구성된다. 팀장용 운영 이력과 보고서 검토는 별도 화면이다.

## 로컬에서 실행

**Windows:** `runtime/run-demo-windows.bat` 실행.

**Ubuntu/macOS:** Python 3.11 이상에서 아래 순서로 실행한다.

```bash
cd runtime
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python app.py --demo
```

| 주소 | 용도 |
| --- | --- |
| [127.0.0.1:8765/](http://127.0.0.1:8765/) | 직원 접수·조회. 로그인 없음 |
| [127.0.0.1:8765/staff](http://127.0.0.1:8765/staff) | 인프라팀. 데모 계정 `lead`(팀장), `min`·`ji`(담당자), 비밀번호 `demo-ticket-1` |

직원과 담당자는 일반·시크릿 창처럼 다른 브라우저 세션에서 열어야 두 역할의 차이를 보기 쉽다. [실행판 상세 안내와 기존 버전 업데이트 방법](runtime/README.md)

## 검증한 것과 하지 않은 것

| 확인 | 범위 |
| --- | --- |
| 서버 테스트 22개 | 배정 권한, 요청 조회, 내부 답변 차단과 이력 보존, 삭제 권한, Excel 등 |
| 실시간 HTTP 테스트 | 직원↔담당자 대화, 재연결의 증분 복구, 프로필 변경·알림 반영 |
| 실제 실행판 화면 | 이 문서의 캡처는 WebKit 1440px/390px 뷰포트에서 2×로 렌더링. 직원 응답에 내부 피드백이 없고, 종결 후 이력이 남는 것을 별도로 확인했다. |
| 미검증 | 운영 서버 배포, 실기기 전체 및 브라우저별 전수검증, 운영 장애 대응·복구 |

## 소스와 작업 기록

| 찾는 내용 | 위치 |
| --- | --- |
| 실행 가능한 서버·프론트엔드 | [`runtime/`](runtime/README.md) · [구조와 코드 시작점](docs/wiki/architecture.md) |
| 역할 권한, 상태 전환, 기존 기능을 유지한 이유 | [제품 기준](docs/wiki/product-baseline.md) · [결정 이력](docs/wiki/decisions/decision-register.md) |
| 시인성·편의성을 판단한 방식과 시행착오 | [작업 스타일](docs/wiki/work-style.md) · [테마 결정](docs/wiki/decisions/theme-and-visual-language.md) |
| 실제 서버가 없는 화면 비교용 HTML | [PC·모바일 34차 독립 시안](previews/README.md) |

AD·원격 제어·트레이 앱은 이 실행판의 범위가 아니다. 이 저장소에는 운영 DB, 실제 첨부, 운영 설정, 내부 가이드를 넣지 않는다.
