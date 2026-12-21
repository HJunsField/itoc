---
title: ITOC 화면과 설계 결정
type: screen-evidence
scope: runtime-1.4.29
---

# 화면으로 보는 설계 결정

[위키 인덱스](INDEX.md) · [따라 하기](../demo-walkthrough.md) · [캡처 사양과 이전 버전](../screenshots/README.md)

아래는 **v1.4.29 로컬 실행판**을 WebKit에서 2×로 찍은 화면이다. 가상 프린터 요청 **IT-0008**을 직원과 인프라 담당자 시점에서 본다. S01은 입력 전 화면이고, S02~S06은 한 티켓의 서로 다른 시점이다. 이미지를 누르면 원본을 연다. 모바일 표기는 390px 브라우저 뷰포트이며 실기기 검증은 아니다.

## S01 · 직원의 새 요청

**PC · 일반 직원 · Classic 라이트.** ‘새 요청’과 ‘내 요청’을 로그인 없이 같은 페이지에서 볼 수 있다. 이 사진은 폼과 ‘사진 첨부’ 버튼을 보여준다. **접수 결과는 S02**에서 본다. S03과 비교하면 역할별 화면 구조는 다르지만 밝은 회색 바탕과 버튼 배색을 공유한다.

[![직원 접수 폼과 내 요청](../screenshots/walkthrough/employee-form.webp)](../screenshots/walkthrough/employee-form.webp)

[직원·인프라팀 배색 결정](decisions/theme-and-visual-language.md) · [직원 접수와 조회 권한](decisions/data-reporting-and-boundaries.md)

## S02 · 접수 직후 내 요청

**모바일 · 일반 직원 · Classic 라이트.** IT-0008 상세에 ‘미배정’, ‘첨부 사진 미리보기 (1)’, ‘요청이 접수되었습니다’가 보인다. 제출 버튼을 누르기 전 화면도, 확인 코드 발급 화면도 아니다.

[<img src="../screenshots/walkthrough/01-received.webp" width="300" alt="IT-0008 접수 후 내 요청 상세, 미배정 상태와 첨부 1장">](../screenshots/walkthrough/01-received.webp)

[티켓의 수명과 조회 기준](product-baseline.md)

## S03 · 요청 센터와 상태 필터

**PC · 인프라 담당자 · Classic 라이트.** 상단의 상태 카드 다섯 개, 왼쪽 정렬된 ‘요청 목록’, 이슈 유형·검색·내 담당 필터를 확인할 수 있다. 오른쪽에는 IT-0008의 ‘처리 중’ 상태와 ‘사진 (1)’, ‘1:1 대화’ 버튼이 보인다.

[![Classic 요청 센터의 상태 카드와 IT-0008 상세](../screenshots/walkthrough/classic-board.webp)](../screenshots/walkthrough/classic-board.webp)

[상태 드롭다운을 없애고 제목을 왼쪽으로 돌린 이유](decisions/navigation-and-density.md)

## S04 · 첨부와 내부 피드백을 보는 1:1

**PC · 배정 담당자 · Ember 라이트.** 협업 센터에서 연 IT-0008 처리 창이다. 첨부 미리보기, 직원에게 보낸 진행 메시지, ‘피드백 요청(내부)’과 ‘피드백 답변(내부)’, ‘완료 처리’가 보인다. **이미 피드백이 열린 시점**이라 ‘동료 피드백 요청’ 버튼이나 동료의 기본 답변 입력 모드는 이 장면에 나오지 않는다.

[![Ember PC 1:1에서 첨부, 공개 메시지, 내부 요청과 답변을 함께 확인](../screenshots/walkthrough/02-processing.webp)](../screenshots/walkthrough/02-processing.webp)

[사진·대화·협업을 같은 창에 둔 이유](decisions/chat-and-collaboration.md)

## S05 · 완료 뒤에도 남는 피드백

**모바일 · 인프라팀 · Ember 라이트.** ‘열려 있는 피드백 요청이 없습니다’ 아래에 IT-0008의 ‘피드백 내역 (1건)’과 답변 작성자가 보인다. 화면 상단 왼쪽은 티켓 홈, 하단은 Ember 메뉴다. 이 사진은 Excel이 아니라 **협업 내역 화면**이다.

[<img src="../screenshots/walkthrough/03-feedback-history.webp" width="300" alt="모바일 Ember 협업 센터에서 활성 요청은 비어 있고 IT-0008 응답 하나가 내역에 남음">](../screenshots/walkthrough/03-feedback-history.webp)

[모바일 메뉴 결정](decisions/navigation-and-density.md) · [피드백을 보존한 이유](decisions/chat-and-collaboration.md)

## S06 · 직원이 확인한 뒤의 종결

**모바일 · 일반 직원 · Classic 라이트.** IT-0008에 ‘종결’, 조치 결과, 담당자가 공개로 보낸 메시지와 직원 확인 기록이 보인다. S04의 동료 응답은 이 화면에 없다. 캡처 밖의 비공개 경계는 직원 API 응답도 별도로 확인했다. 이 건은 **직원이 직접 확인**한 것이며 1시간 자동 종결 화면이 아니다.

[<img src="../screenshots/walkthrough/04-closed.webp" width="300" alt="직원 내 요청에서 종결 상태와 조치 결과 및 공개 기록을 확인">](../screenshots/walkthrough/04-closed.webp)

[역할별 접근과 종결 기준](product-baseline.md) · [서버 검증 범위](handoff-and-verification.md)

## 이 화면 묶음에 없는 것

- **다른 테마·상태:** Classic/Ember 다크, 모바일 Classic 메뉴, 미배정 티켓의 배정 버튼 묶음, 프로필 편집, 알림이 0건인 화면은 이 묶음의 캡처에 없다.
- **별도 화면·산출물:** 위치맵, 보고서, 운영 이력, 팀 실적 Excel은 위 화면으로 증명하지 않는다. [보고·권한의 정책](decisions/data-reporting-and-boundaries.md)과 [검증 기록](handoff-and-verification.md)을 확인한다.
- **조작과 검증:** 사진 확대, 초안 유지, 삭제 권한, 자동 종결은 정지 화면만으로 판정하지 않는다. 독립 시안의 배치를 비교하려면 [PC·모바일 34차 시안](../../previews/README.md)을 연다.
