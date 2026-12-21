# ITOC · IT 지원 센터

직원이 IT 요청을 접수하고 인프라팀이 배정·대화·조치·종결하는 웹 앱이다.

| 경로 | 내용 |
| --- | --- |
| [runtime/](runtime/README.md) | 로컬에서 실행되는 v1.4.27 서버와 화면, 테스트 |
| [previews/](previews/README.md) | Classic·Ember PC·모바일 34차 독립 시안. 실행판은 이를 기준으로 서버에 통합 |
| [docs/wiki/](docs/wiki/INDEX.md) | LLM 위키용 작업 스타일, 제품 기준, 디자인 결정과 검증 방법 |

Windows에서는 `runtime/run-demo-windows.bat`를 실행한다. Ubuntu에서는 `runtime/`에서 Python 3.11 이상으로 다음을 실행한다.

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python app.py --demo
```

[직원 화면](http://127.0.0.1:8765/) · [인프라팀 화면](http://127.0.0.1:8765/staff)  
시안은 HTML을 브라우저에서 직접 연다. 실행판과 시안 모두 실제 운영 데이터 대신 가상 데이터만 사용한다.
