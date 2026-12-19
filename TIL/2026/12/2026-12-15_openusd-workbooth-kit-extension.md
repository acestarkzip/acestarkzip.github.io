<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df781d88c02cd465aa25d94 -->

# OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기

> - **날짜 :** 2026-12-15
> - **내용 :** OpenUSD의 reference, payload, variant, layer를 이용해 작업 부스를 조립하고, Kit 익스텐션으로 장면의 정보를 읽고 조작하는 흐름을 정리한다.

학습일: 2026-12-15

---

## 요약

- OpenUSD는 단일 장면 파일을 넘어 여러 레이어와 에셋을 조합해 장면을 구성한다.
- Reference는 외부 prim을 장면에 참조하고, payload는 큰 콘텐츠를 필요할 때 로드하도록 돕는다.
- Variant와 layer는 같은 장면의 선택 가능한 상태와 비파괴 편집을 관리한다.
- DLI 실습에서는 부스 장면을 구성하고 Kit 익스텐션으로 USD 정보를 확인·조작한다.
- 파일 구성과 UI 조작 결과는 기록하지만, 사용자의 Kit 환경에서 실행한 성과로 오인하지 않는다.

**English summary:** This note assembles a work booth using OpenUSD composition arcs, variants, and layers, then connects the scene to an Omniverse Kit extension. It emphasizes non-destructive composition and distinguishes references, payloads, variants, and edit layers.

*NVIDIA DLI STEPS DLI3+DLI5 STEP 5 `present_STEP_5-1`~`5-9`, 부스 장면 및 Kit extension 자료를 기준으로 작성했다.*

## 이 글을 읽는 순서

DAY 16에서 PL-2M 관절 제어와 Reach 과제를 봤다. 이번에는 로봇이 들어갈 산업 작업 부스를 USD 방식으로 조립하고, 반복 작업을 위한 Kit UI를 만든다. 먼저 Stage와 layer의 역할을 이해하고, reference·payload·variant로 에셋을 나눈 뒤 extension 구조와 검증 방법을 살핀다.

## 1. Stage와 Prim

USD Stage는 장면을 구성하는 prim 계층과 속성·관계를 담는 작업 공간이다. Prim은 로봇, 바닥, 조명, 카메라처럼 장면의 구성 요소를 가리킨다. 경로는 `/World/Booth/Robot`과 같이 계층을 표현한다.

| 개념 | 의미 |
|---|---|
| Stage | 편집 중인 USD 장면 |
| Prim | 장면 안의 개체 또는 구조 노드 |
| Attribute | prim의 값(색상·위치·물리 속성 등) |
| Relationship | 다른 prim/리소스를 가리키는 연결 |
| Layer | 장면 구성·수정 내용을 저장하는 단위 |
| Composition arc | 외부 정의를 Stage에 합성하는 규칙 |

USD의 강점은 에셋을 복사해 한 파일로 뭉치는 대신, 원본을 참조하고 필요한 변경을 별도 레이어로 쌓을 수 있다는 데 있다.

## 2. Reference와 Payload

Reference는 다른 USD 파일의 prim을 현재 Stage로 합성하는 composition arc다. 참조된 에셋의 원본을 별도로 관리하며 부스 파일에서는 배치와 연결을 표현할 수 있다.

Payload도 외부 내용을 포함하지만, 큰 subtree를 Stage 생성 시점에 지연 로딩할 수 있는 선택을 제공한다. 모든 상황에서 payload가 reference보다 낫다는 뜻은 아니다. 자주 필요한 단순 부품, 대형 공간, 협업·로딩 조건을 고려해 선택한다.

| 특징 | Reference | Payload |
|---|---|---|
| 장면 합성 | 외부 prim을 합성 | 외부 prim을 합성 |
| 로딩 선택 | 기본적으로 합성에 포함 | 지연 로드/언로드 선택 가능 |
| 적합한 상황 | 자주 필요한 에셋 | 크고 선택적으로 필요한 subtree |
| 검토 사항 | asset 경로와 override | payload load 상태와 경로 |

## 3. Layer와 비파괴 편집

USD Stage는 여러 layer를 함께 합성할 수 있다. 원본 에셋을 직접 고치지 않고, 프로젝트 편집 내용을 별도 layer에 기록하면 원본 업데이트와 사용자 조정을 구분하기 쉽다.

레이어 강도(layer strength)는 같은 속성에 여러 값이 있을 때 어떤 opinion이 최종 Stage에 반영되는지에 영향을 준다. 편집이 보이지 않으면 해당 layer가 Stage에 추가됐는지, mute된 상태인지, edit target으로 선택됐는지, 다른 강한 layer가 값을 덮는지 확인한다.

| 안전한 편집 흐름 | 목적 |
|---|---|
| 원본 에셋은 읽기 전용으로 둔다 | 공유 원본 보호 |
| 프로젝트 layer 생성 | 작업 부스 편집만 저장 |
| edit target 확인 | 수정이 기록될 위치 지정 |
| 저장 후 reopen | 저장된 composition 검증 |
| 원본 업데이트 비교 | 비파괴 합성 확인 |

## 4. Variant로 선택 가능한 구성을 만든다

Variant set은 한 prim에 여러 대안을 넣고 Stage에서 활성 선택을 고르는 방식이다. 예를 들어 작업대 위치, 장비 유형, 부스 배치안을 선택할 수 있다. Variant는 단순한 파일 복제보다 선택 가능한 차이를 한 구성 안에 표현한다.

Variant 선택은 로봇의 고정된 실물 성능 데이터를 자동으로 대체하지 않는다. variant마다 실제 물리·충돌·연결이 유효한지 확인하고, 선택이 바뀐 뒤 참조된 하위 prim이 기대한 구성이 됐는지 확인한다.

## 5. 작업 부스 조립

DLI 실습은 바닥·부스·설비·로봇 에셋을 Stage에 조합한다. 합성 구조를 읽을 때는 각 에셋의 root prim, 기준 축, 단위, origin과 중첩 관계를 확인한다.

```text
/World
  /Environment
  /Booth (project layer)
    /Table (reference)
    /Robot (reference)
    /Conveyor (payload 또는 reference)
    /Lights
```

위 경로는 설명용 예시다. 실제 DLI 파일의 prim path를 그대로 나타내지 않는다. 프로젝트에서는 에셋 경로, Stage 단위, up axis와 배치 좌표를 명시한다.

## 6. Kit 익스텐션의 기본 구조

Kit extension은 애플리케이션에 추가 기능을 등록하는 패키지다. 일반적으로 extension metadata, Python 모듈, UI 코드, 아이콘·설정 파일로 구성된다. DLI 실습은 Stage 정보를 확인하거나 USD 내용을 조작하는 창을 만든다.

| 구성 | 책임 |
|---|---|
| extension.toml | extension ID, dependencies, entry point 설정 |
| Python package | 시작·종료 lifecycle과 기능 구현 |
| UI | 버튼·목록·속성 표시 |
| USD API | Stage/prim 탐색·값 읽기·편집 |
| dependency | 필요한 Kit·USD 모듈 선언 |

익스텐션 lifecycle에서 startup에 만든 UI·이벤트 구독은 shutdown에서 정리한다. 여러 번 enable/disable할 때 창이 중복되거나 event callback이 남지 않는지 확인한다.

## 7. Stage를 읽는 창 만들기

익스텐션 UI는 Stage를 현재 열려 있는 문서로 읽는다. 사용자가 Stage를 바꾸거나 prim을 선택했을 때 UI가 오래된 Stage 참조를 쓰지 않도록 현재 context를 가져온다. 버튼을 누르는 순서와 선택된 prim 경로를 상태 표시로 알려 주면 초보자도 동작을 이해하기 쉽다.

USD를 편집하는 extension은 변경을 어느 layer에 기록하는지 분명히 해야 한다. 원본 파일 위에 직접 값을 덮는 기능은 안전하지 않으므로 edit target과 저장 정책을 사용자에게 보이도록 구성한다.

## 8. 독립 구현에서 확인할 것

1. extension이 Kit Extension Manager에서 발견되는가?
2. dependency가 설치 환경에서 해결되는가?
3. enable 시 창이 한 번만 생성되는가?
4. 현재 Stage 및 prim 선택이 바뀔 때 UI가 갱신되는가?
5. 편집 결과가 의도한 project layer에 들어가는가?
6. 저장·재실행 뒤에도 reference와 variant 선택이 유지되는가?
7. disable 이후 callback·window가 남지 않는가?

DLI 제공 에셋과 코드의 구체적 import 이름은 Isaac Sim/Kit 버전에 따라 달라질 수 있다. 설치 버전의 extension template와 실습 파일을 기준으로 가져온다.

## 9. 흔한 문제

| 증상 | 우선 확인할 것 |
|---|---|
| 참조 에셋이 안 보임 | asset path, root prim, layer mute 상태 |
| 수정이 저장되지 않음 | edit target, layer save, permission |
| variant 전환이 보이지 않음 | variant set·selection 경로, composition |
| extension이 로드되지 않음 | extension ID, dependencies, console 로그 |
| UI가 여러 번 생김 | startup 중복 호출, shutdown 정리 |
| Stage에서 찾은 prim이 stale | 현재 USD context를 다시 획득 |

## 10. 핵심 정리와 스스로 점검하기

- Reference는 외부 prim을 합성하고, payload는 대형 subtree를 지연 로드할 선택지를 제공한다.
- Layer는 편집을 분리하고, variant는 선택 가능한 대체 구성을 기록한다.
- Kit extension은 UI뿐 아니라 lifecycle·dependency·USD edit target까지 책임진다.
- 작업 부스는 원본 에셋을 보존하고 project composition으로 조립하는 것이 핵심이다.

점검 질문: reference와 payload의 로딩 차이는? Stage에서 직접 저장된 edit target은 무엇인가? 원본 USD를 보호하면서 부스 위치만 조정하려면 어느 layer를 편집할까? Kit extension을 disable할 때 무엇을 정리해야 할까?

## 11. 다음 글

DAY 18에서는 이동·도킹, 컵 인식과 집기를 하나의 미션으로 연결한다. 지도·주행·팔 조작이 각자 성공하는지를 넘어 순서와 handoff를 확인한다.

[← 16일차: PL-2M 관절 제어와 Reach 강화학습](https://www.sssrobotics.com/archive/pl2m-joint-control-reach-rl/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [18일차: 이동·도킹·컵 인식과 집기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/)

## References

- NVIDIA DLI STEP 5 `present_STEP_5-1`~`5-9`, 사용자 제공 STEPS DLI3+DLI5 자료
- OpenUSD 공식 문서: composition arcs, layers, variants, payloads
- Omniverse Kit extension template 및 공식 개발 문서 (해당 Kit 버전 기준)
