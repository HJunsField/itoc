<div align="center">
  <h1>ITOC</h1>
  <p><strong>IT Operations Center</strong></p>
  <p>직원 지원 요청과 인프라팀의 배정·처리·협업·운영 기록을 통합하는 사내 IT 서비스 데스크</p>
  <p><em>Internal IT service desk for ticket management, collaboration and operational reporting.</em></p>
  <p><strong>v1.4.30</strong> · Python 3.11+ · FastAPI · SQLite · JavaScript</p>
  <p><a href="#주요-기능">기능</a> · <a href="#업무-흐름">흐름</a> · <a href="#화면">화면</a> · <a href="#시스템-구조">구조</a> · <a href="#빠른-실행">실행</a> · <a href="#개발과-학습-안내">개발 기록</a> · <a href="#검증-범위">보안·검증</a> · <a href="#다운로드와-문서">다운로드</a></p>
</div>

[![PC 요청 센터: 상태별 티켓 현황과 목록 및 상세](docs/screenshots/walkthrough/classic-board.webp)](docs/screenshots/walkthrough/classic-board.webp)

인프라팀의 업무 순서와 권한을 고려해 일반 직원의 지원 요청은 간소화하고, 운영자는 접수부터 종결까지의 처리 내역을 추적할 수 있도록 설계했습니다. 현재 버전은 로컬 실행판이며 모든 예시 데이터는 가상 데이터입니다.

## 주요 기능

| 영역 | 기능 |
| --- | --- |
| **직원 포털** | 무계정 접수, 사진 첨부, 요청 번호·확인 코드 조회, 공개 대화, 조치 확인 및 추가 확인 요청 |
| **요청 센터** | 상태 카드 기반 필터, 검색, 이슈 유형, 담당자 지정·내 요청 필터, 처리 완료·종결 관리 |
| **1:1 대화** | 사진 미리보기·확대, 직원 메시지와 내부 메모 분리, 미확인 메시지 수·알림, 본인 메시지 삭제 |
| **협업 센터** | 동료에게 피드백 요청, 같은 티켓에서 내부 답변, 처리 완료 후 피드백 이력 보존 |
| **IP 대장·위치맵** | 이름·부서·IP·장비·좌석 검색 및 등록 위치 확인. 실제 네트워크 탐색이나 직원 인증은 수행하지 않음 |
| **실적·보고서** | 기간별 담당자 실적, 관련 티켓 확인, Excel 3개 시트(팀 실적·업무 처리 상세·피드백 상세), 장애 대응·반복 개선 보고서 |
| **권한·운영 이력** | 담당자·팀장 권한별 API 검사, 처리 중 재배정 제한, 팀장 운영 이력과 보고서 검토 |
| **반응형 화면** | 인프라팀 Classic·Ember 라이트/다크, 모바일 하단 메뉴와 홈. 일반 직원은 Classic 라이트로 통일 |

## 업무 흐름

```mermaid
flowchart LR
  A["직원 요청 접수"] --> B["요청번호·확인코드 발급"]
  B --> C["미배정"]
  C --> D["담당자 배정"]
  D --> E["처리 중"]
  E -. "첨부·1:1·동료 피드백" .-> H["내부 처리 기록"]
  E --> F["직원 확인 대기"]
  F -->|"직원 확인 또는 1시간 경과 후 서버 처리"| G["종결"]
  F -->|"추가 확인 요청"| E
  G --> I["실적·보고서"]
  H --> I
```

처리 완료와 종결은 서로 다른 상태로 기록합니다. 각 티켓은 확인 대기 진입 시각으로부터 1시간 후 자동 종결 대상이 되며, 재시작 시에도 대상 티켓을 검사합니다. [상태 전이 및 자동 종결 테스트](runtime/test_app.py#L419-L464)

## 화면

아래 화면은 이전 승인 실행판 v1.4.29의 실제 렌더링 캡처입니다. v1.4.30은 성능 최적화만 적용해 UI 소스(버전 표기 제외)를 유지했지만 새 캡처는 촬영하지 않았습니다.

가상 프린터 요청 **IT-0008**을 기준으로 접수·배정·1:1 처리·협업 이력·종결 화면을 캡처했습니다. 위치맵·실적·보고서·운영 이력과 다크 모드는 동일 버전의 별도 데모 실행에서 추가 캡처했습니다. 각 이미지를 클릭하면 원본을 확인할 수 있습니다.

### PC

<table>
  <tr>
    <td width="50%" align="center"><a name="01-직원이-요청을-접수한다"></a><a href="docs/screenshots/walkthrough/employee-form.webp"><img src="docs/screenshots/walkthrough/employee-form.webp" alt="일반 직원의 IT 지원 요청 양식과 내 요청"></a><br><b>직원 접수</b> · 무계정 요청 및 조회</td>
    <td width="50%" align="center"><a name="02-인프라팀이-요청을-분류하고-담당자를-배정한다"></a><a href="docs/screenshots/walkthrough/classic-board.webp"><img src="docs/screenshots/walkthrough/classic-board.webp" alt="Classic 라이트 요청 센터의 상태 카드, 필터 및 처리 중 티켓"></a><br><b>요청 센터 · Classic 라이트</b> · 상태별 목록과 티켓 정보</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a name="03-담당자가-11-대화에서-조치하고-동료에게-자문을-구한다"></a><a href="docs/screenshots/walkthrough/02-processing.webp"><img src="docs/screenshots/walkthrough/02-processing.webp" alt="Ember 라이트 1:1 창의 첨부와 공개 메시지·내부 피드백"></a><br><b>1:1 대화 · Ember 라이트</b> · 첨부 확인 및 내부 협업</td>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/ip-map.webp"><img src="docs/screenshots/gallery/ip-map.webp" alt="Classic 라이트 IP 관리대장과 부서별 좌석 위치맵"></a><br><b>IP 대장 · 위치맵</b> · 장비·부서·좌석 검색</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/metrics.webp"><img src="docs/screenshots/gallery/metrics.webp" alt="Ember 라이트 팀 실적: 기간별 집계, 접수 이슈 유형, 담당자별 실적"></a><br><b>팀 실적 · Ember 라이트</b> · 기간별 집계 및 Excel</td>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/reports.webp"><img src="docs/screenshots/gallery/reports.webp" alt="Classic 라이트 보고서 목록과 Excel 다운로드"></a><br><b>보고서</b> · 저장된 팀 실적 보고서</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/ember-dark.webp"><img src="docs/screenshots/gallery/ember-dark.webp" alt="Ember 다크 요청 센터"></a><br><b>Ember 다크</b></td>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/classic-dark.webp"><img src="docs/screenshots/gallery/classic-dark.webp" alt="Classic 다크 요청 센터"></a><br><b>Classic 다크</b></td>
  </tr>
  <tr><td colspan="2" align="center"><a href="docs/screenshots/gallery/operations.webp"><img src="docs/screenshots/gallery/operations.webp" width="650" alt="팀장 전용 운영 이력: 보고서 생성, 직접 종결, 자동 종결"></a><br><b>운영 이력</b> · 티켓별 처리 상태와 보고서 활동</td></tr>
</table>

### 모바일

<table>
  <tr>
    <td width="50%" align="center"><a href="docs/screenshots/walkthrough/01-received.webp"><img src="docs/screenshots/walkthrough/01-received.webp" alt="IT-0008 접수 직후 내 요청 미배정 상태"></a><br><b>접수 완료</b> · 직원용 요청 상세</td>
    <td width="50%" align="center"><a href="docs/screenshots/walkthrough/03-feedback-history.webp"><img src="docs/screenshots/walkthrough/03-feedback-history.webp" alt="Ember 모바일 협업 센터에서 활성 요청은 없고 답변 이력이 남음"></a><br><b>협업 내역</b> · 완료 후 피드백 이력</td>
  </tr>
  <tr>
    <td width="50%" align="center"><a name="04-조치-결과를-전달하고-티켓을-종결한다"></a><a href="docs/screenshots/walkthrough/04-closed.webp"><img src="docs/screenshots/walkthrough/04-closed.webp" alt="일반 직원의 조치 결과 메뉴와 종결 상태"></a><br><b>직원 확인·종결</b> · 공개 대화 및 조치 결과</td>
    <td width="50%" align="center"><a href="docs/screenshots/gallery/mobile-classic.webp"><img src="docs/screenshots/gallery/mobile-classic.webp" alt="Classic 모바일 요청 센터 상태 카드 및 티켓 목록"></a><br><b>요청 센터 · Classic</b> · 상태와 검색 필터</td>
  </tr>
</table>

PC 원본은 2880 × 1800px(직원 접수 양식 2880 × 1720px), 모바일 원본은 780 × 1688px입니다. 모바일 종결 화면은 직원이 확인한 결과이며, 운영 이력에서는 별도 가상 티켓의 자동 종결 기록도 확인할 수 있습니다. [캡처 환경 및 버전](docs/screenshots/README.md)

<a name="운영-기능"></a>
## 시스템 구조

```mermaid
flowchart LR
  E["직원 브라우저 /"] -->|"HTTP API"| A["FastAPI"]
  F["인프라팀 브라우저 /staff"] -->|"인증된 HTTP API"| A
  A --> D[("SQLite")]
  A --> X["Excel"]
  A -->|"SSE 변경 알림"| E
  A -->|"SSE 변경 알림"| F
```

| 영역 | 기술 및 구현 |
| --- | --- |
| 프론트엔드 | HTML, CSS, JavaScript, Classic·Ember 공통 테마 및 반응형 레이아웃 |
| 서버 | Python, FastAPI, 역할 확인·조회 세션·상태 전이 |
| 데이터 | SQLite, 티켓·대화·피드백·이력의 영속화 |
| 실시간 통신 | SQLite 커밋 공유 감시, 세션별 SSE 변경 알림 및 재연결 후 변경분 조회 |
| 보고서 | Excel(.xlsx), 팀 실적·업무 상세·피드백 기록 |
| 검사 | Python unittest, Node UI 이벤트 검사, HTTP 테스트, WebKit 화면 검증 |

```text
runtime/          실행판 및 테스트
  app.py          티켓·권한·데이터·실적·보고서
  platform_api.py HTTP 처리 및 정적 파일 연결
  web/            사용자 인터페이스 및 API 연동
previews/         PC·모바일 독립 비교 시안
docs/             설계 결정, 검증, 화면 자료
```

<a name="로컬-실행"></a>
## 빠른 실행

Python 3.11 이상이 필요합니다. 최초 패키지 설치에는 인터넷 연결이 필요합니다.

**Windows:** 저장소를 내려받아 압축을 풀고 `runtime/run-demo-windows.bat`를 실행합니다.

**Ubuntu/macOS:**

```bash
cd runtime
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python app.py --demo
```

| 진입점 | 접속 |
| --- | --- |
| 직원 | [http://127.0.0.1:8765/](http://127.0.0.1:8765/) · 로그인 없음 |
| 인프라팀 | [http://127.0.0.1:8765/staff](http://127.0.0.1:8765/staff) · `lead`(팀장), `min`·`ji`(담당자), 데모 비밀번호 `demo-ticket-1` |

일반 창과 시크릿 창 등 서로 다른 브라우저 세션을 사용하면 직원과 담당자의 화면을 비교할 수 있습니다. [상세 실행·기존 버전 업데이트](runtime/README.md)

## 개발과 학습 안내

**[개발 인수 문서 · HANDOFF.md](HANDOFF.md)**: 대화 기록 없이 프로젝트를 이어받기 위한 최신 기준, 변경 승인 절차와 검증 목록입니다.

- [제품 기준](docs/wiki/product-baseline.md): 역할, 상태 전이, 데이터 보호
- [설계 결정](docs/wiki/design-decisions.md): 테마·배치·상호작용과 결정 이유
- [시스템 구조 및 코드 경로](docs/wiki/architecture.md): 기능 수정 시 진입점
- [업무 재현 순서](docs/demo-walkthrough.md): 접수부터 종결까지의 실습

## 성능 개선 · v1.4.30

기능과 UI를 보존한 상태에서 승인된 경량화 항목을 구현했습니다. 새 공개 정적 URL에만 gzip·immutable 캐시를 적용하고, HTML·인증·API·첨부·SSE 응답은 `no-store`를 유지합니다. 목록 요약을 일괄 쿼리로 조회하고, 유휴 SSE 연결의 반복 DB 조회를 공유 감시로 대체했습니다.

| 동일 합성 테스트 | v1.4.29 → v1.4.30 |
| --- | ---: |
| CSS·JS 실제 HTTP body 전송량 | 355,696 → 90,844 B (-74.46%) |
| 담당자 목록 1,000건의 SELECT | 4,003 → 3회 |
| 담당자 목록 1,000건의 인프로세스 왕복 지연 중앙값 | 110.195 → 53.402 ms |
| 담당자 목록 1,000건의 Python peak allocation | 5,313,543 → 4,308,542 B (-18.9%) |
| 8개 SSE 유휴 연결(약 3초)의 DB 연결 | 124 → 0회(공유 `data_version` 확인 21회) |

전후 가상 데이터의 목록 응답은 동일했습니다. 작은 목록의 지연은 일부 표본에서 더 길었으며, RAM 수치는 `tracemalloc`으로 측정한 Python 할당량이지 전체 프로세스 RSS가 아닙니다. 실제 운영 지연·부하와 브라우저 재방문은 미검증입니다. [상세 성능 기록·재현·한계](runtime/PERFORMANCE.md) 및 [실측 증거](runtime/evidence/perf-v1.4.30/).

## 검증 범위

v1.4.30의 로컬 검증 결과입니다. 외부 보안 인증이나 운영 환경에서의 검증 결과는 아닙니다.

| 항목 | 상태 | 근거 |
| --- | --- | --- |
| 서버 회귀 테스트 22개 | PASS | [test_app.py](runtime/test_app.py): 배정·조회·삭제 권한, 피드백 분리, 자동 종결, Excel |
| UI 이벤트 및 실시간 HTTP | PASS | [test_ui.cjs](runtime/test_ui.cjs), [test_live.py](runtime/test_live.py): 입력, 메시지, 재연결·알림 |
| 성능·권한·이관 테스트 | PASS | [목록/전송/실시간/DB 이관](runtime/PERFORMANCE.md): 응답 일치, 130건 재생, 세션 취소·만료, 감시 실패 복구 |
| 화면 캡처 | v1.4.29 CAPTURED | [WebKit 렌더링 자료](docs/screenshots/README.md); v1.4.30 UI 소스 보존, 새 캡처 미실시 |
| 운영 배포, 백업·복구, 동시 사용자 부하, 실기기 전수 검증 | NOT TESTED | 별도 운영 환경에서 검증 필요 |

직원과 인프라팀의 접근 권한은 서버 API에서 검사합니다. 운영 DB·실제 사용자 첨부·사내 설정은 저장소에 포함하지 않습니다. 현재는 루프백 HTTP 기반 로컬 데모이며, 실제 사내망에 배포하려면 HTTPS, 백업, 권한과 보존 정책을 검증해야 합니다.

## 다운로드와 문서

- **소스:** [GitHub main ZIP](https://github.com/HJunsField/itoc/archive/refs/heads/main.zip) (현재 공개 저장소)
- **실행판:** [runtime](runtime/README.md)
- **독립 화면 시안:** [PC·모바일 34차](previews/README.md)

| 문서 | 내용 |
| --- | --- |
| [설계 위키](docs/wiki/INDEX.md) | 결정 과정과 개발 기준 |
| [검증·인수 기록](docs/wiki/handoff-and-verification.md) | 테스트와 미검증 범위, 새 환경 인수 |
| [결정 이력](docs/wiki/decisions/decision-register.md) | 변경의 이유와 이전 선택 |
| [화면 자료](docs/screenshots/README.md) | 원본 이미지, 버전, 렌더링 환경 |
| [성능 개선 기록](runtime/PERFORMANCE.md) | 전후 측정, 재현 테스트, 운영 한계 |
| [변경 기록](CHANGELOG.md) | 실행판 버전별 변경 및 보존 기준 |

AD 연동, 원격 제어, 트레이 앱은 현재 구현 범위에 포함되지 않습니다.
