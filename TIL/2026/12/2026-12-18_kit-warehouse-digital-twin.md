<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7813287a8cd80362863cc -->

# Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합

> - **날짜 :** 2026-12-18
> - **내용 :** 디지털 트윈이 단순히 비슷하게 생긴 3D 장면이 아니라 목적에 맞게 물리·센서·작업 흐름까지 대응되는 가상 모델이라는 점을 설명한다. OpenUSD로 창고 장면을 조립하고, 물리 속성과 컨베이어, 로봇 미션을 연결해 Kit 앱으로 묶는 흐름과 4주 과정 전체를 초보자 눈높이로 정리한다.

학습일: 2026-12-18

---

## 요약

- 디지털 트윈은 실제 공장·창고를 목적에 맞게 가상으로 옮겨 놓은 모델이다. 겉모습이 비슷한 것은 시작일 뿐이고, 물리 속성, 센서, 장비 동작, 작업 흐름이 쓰려는 목적에 맞아야 한다.
- 창고처럼 큰 장면은 17일차의 OpenUSD 방식(참조·지연 로딩·선택지·레이어)으로 조립해야 여러 사람이 원본을 망가뜨리지 않고 관리할 수 있다.
- 보기 좋은 모양(시각 메시)과 물리 계산용 모양(충돌 형상)은 목적이 다르다. 컨베이어도 벨트가 움직여 보이는 것과 물건을 실제로 옮기는 것은 다르다.
- 장면·장비·로봇 미션을 Kit 앱 하나로 묶으면 누구나 같은 조건으로 열어 검토하고 시험할 수 있다. 다만 "현실과 맞는다"고 말하려면 현장 데이터와 비교하는 검증이 따로 필요하다.

**English summary:** This note builds a warehouse digital twin inside an Omniverse Kit app. It defines a digital twin by purpose rather than appearance, assembles the warehouse with OpenUSD composition, separates visual meshes from colliders, checks that conveyors actually move objects, connects robot missions with shared frames and time, packages the result as a Kit app, and outlines how the twin should be validated against real measurements. It closes with a review of the four-week course.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

19일차에는 창고 순찰 주행 데이터를 만들었다. 마지막 날인 20일차에는 그 창고 자체를 가상으로 만든다. 장면을 조립하고, 장비가 실제로 동작하게 하고, 로봇의 일을 연결해 하나의 앱으로 묶는다. 4주 동안 배운 OpenUSD(4·17일차), 물리(2일차), 로봇 미션(18일차), Kit 앱(8일차)이 모두 여기서 만난다.

1절에서 디지털 트윈이 무엇인지 정하고, 2~4절에서 창고 장면을 조립·검토한다. 5~6절은 물리 속성과 컨베이어, 7~8절은 미션과 구성 요소 사이의 약속이다. 9~10절에서 앱으로 묶고 검증 계획을 세우고, 11절의 실습 로드맵 뒤에 4주 과정을 돌아본다.

## 1. 디지털 트윈은 "목적에 맞게 대응되는" 가상 모델이다

### 비슷하게 생긴 것과 디지털 트윈의 차이

디지털 트윈(digital twin)은 실제 대상(공장, 창고, 로봇)을 쓰려는 목적에 맞게 가상으로 옮긴 모델이다. 멋진 3D 창고 장면은 디지털 트윈의 출발점일 뿐이다. "로봇 동선이 막히지 않는지 검토"가 목적이라면 선반 위치와 통로 폭이 정확해야 하고, "컨베이어 처리량 시험"이 목적이라면 컨베이어 속도와 물체의 물리 동작이 맞아야 한다.

| 수준 | 담는 것 | 한계 |
|---|---|---|
| 시각 장면 | 모양·재질·조명 | 물리적으로 맞게 움직이는지 모른다. |
| 물리 시뮬레이션 | 질량·충돌 형상·관절·접촉 | 실제 물성 값과 차이가 있을 수 있다. |
| 운영 연결 모델 | 센서·장비 상태·명령 연결 | 통신·시간·데이터 품질을 확인해야 한다. |
| 검증된 트윈 | 현장 측정 데이터로 오차를 평가 | 정해진 사용 범위와 갱신 절차가 필요하다. |

수업 실습으로 만든 결과는 위 표에서 "물리 시뮬레이션" 또는 "운영 연결 모델" 수준이다. 실제 창고의 "검증된 트윈"이라고 부르려면 현장 도면·센서·운영 데이터와 비교하는 별도 검증이 필요하다(10절).

### 왜 로봇 개발에 디지털 트윈이 필요한가

실제 창고에서 새 로봇 배치나 동선을 시험하려면 운영을 멈춰야 하고, 실패하면 비용과 위험이 크다. 디지털 트윈에서는 레이아웃을 바꿔 보고, 로봇을 늘려 보고, 문제 상황을 일부러 만들어 보는 일을 안전하게 반복할 수 있다. 14일차의 자동 주행 시험, 19일차의 데이터 생성도 이런 가상 창고 위에서 이루어진다.

## 2. Kit 앱에서 창고 장면을 둘러본다

### 계층부터 확인한다

Kit은 USD 장면을 열고 편집하며 여러 익스텐션을 실행하는 앱 플랫폼이다(8·17일차). 창고 장면을 처음 열면 계층과 참조 관계부터 본다(경로는 설명용 예시).

![Kit 앱에서 연 창고 디지털 트윈. 선반과 팔레트, 상자가 각각 하나의 에셋이다.](https://www.sssrobotics.com/images/articles/kit-warehouse-digital-twin/image-01-whole.webp)

*Kit 앱에서 연 창고 디지털 트윈. 선반과 팔레트, 상자가 각각 하나의 에셋이다.*

```text
/World
  /Warehouse
    /Floor          바닥
    /Racks          선반 (반복 에셋)
    /Conveyor       컨베이어
    /RobotStations  로봇 작업 위치
  /Robots
  /Sensors
  /Lighting
```

| 확인할 것 | 이유 |
|---|---|
| 최상위 Prim | 참조와 배치의 기준이 된다. |
| 단위·위쪽 축 | 에셋끼리 크기·방향이 맞아야 한다. |
| 참조한 에셋 경로 | 경로가 깨지면 물체가 비어 보인다. |
| 지연 로딩 상태 | 불러오지 않은 구역은 보이지 않는다. |

Isaac Sim은 창고 장면을 빠르게 만드는 도구(Warehouse Creator)와 정적 창고 에셋도 제공하므로, 처음에는 이것으로 연습할 수 있다.

## 3. OpenUSD로 창고 에셋을 관리한다

### 창고에 맞춘 쓰임

창고는 같은 선반이 수십 개 반복되고, 구역이 넓고, 여러 사람이 함께 고친다. 17일차에 본 OpenUSD 기능이 여기서 제 역할을 한다.

| OpenUSD 기능 | 창고 트윈에서의 쓰임 |
|---|---|
| 참조(reference) | 공통 로봇·선반·장비 에셋을 다시 쓴다. |
| 지연 로딩(payload) | 넓은 창고 구역을 필요할 때만 불러온다. |
| 선택지(variant) | 레이아웃안·장비 옵션을 바꿔 본다. |
| 레이어(layer) | 작업별 수정과 검토를 분리한다. |
| 인스턴스(instance) | 반복되는 선반을 메모리 효율적으로 다룬다. |

### 인스턴스: 같은 것은 한 번만 기억한다

선반 100개를 각각 복사하면 컴퓨터는 똑같은 모양을 100번 기억한다. 인스턴스(instancing)로 만들면 모양은 한 번만 기억하고 위치만 100개 둔다. 큰 창고 장면을 가볍게 유지하는 핵심 기법이다.

### 다른 컴퓨터에서도 열리게

내 컴퓨터에서는 잘 열리는데 동료 컴퓨터에서는 물체가 비어 보인다면, 에셋 경로가 내 컴퓨터의 폴더를 가리키고 있을 가능성이 크다. 함께 쓸 폴더 구조와 상대 경로 규칙을 정하고, 깨끗한 환경에서 다시 열어 확인한다.

## 4. 바뀐 내용을 검토하고 기록한다

디지털 트윈에서 선반 위치, 충돌 형상, 로봇 작업 위치, 센서 위치가 바뀌면 시뮬레이션 결과도 달라진다. 그래서 "무엇이, 누가, 언제, 왜 바뀌었고, 다시 확인했는지"를 남겨야 한다. 수업에서는 장면 변경을 검토하는 도구도 다뤘다.

| 기록할 것 | 이유 |
|---|---|
| 바뀐 레이어·Prim | 어디가 바뀌었는지 찾는다. |
| 작성자·날짜 | 누구에게 물어볼지 안다. |
| 의도 | 왜 바꿨는지 알면 되돌릴지 판단할 수 있다. |
| 검증 상태 | 바뀐 뒤 경로·충돌·미션을 다시 확인했는지 |

검토 도구는 버전 관리나 기술 검증을 대신하지 않는다. 변경 뒤에는 로봇 경로가 막히지 않는지, 충돌이 생기지 않는지, 미션이 그대로 되는지 다시 시험한다.

## 5. 물리 속성과 충돌 형상을 맞춘다

### 보이는 모양과 부딪히는 모양은 다르다

4일차에 본 것처럼 시각 메시(visual mesh)는 보기 좋게 만든 세밀한 모양이고, 충돌 형상(collider)은 물리 계산에 쓰는 단순한 모양이다. 세밀한 모양을 그대로 물리 계산에 쓰면 느리고 불안정해질 수 있어, 상자·원기둥 같은 단순한 모양을 따로 둔다.

![팔레트를 상자 하나로 감싸면 눈에 보이는 구멍에 지게차 포크가 들어가지 못한다.](https://www.sssrobotics.com/images/articles/kit-warehouse-digital-twin/diagram-collider.svg)

*팔레트를 상자 하나로 감싸면 눈에 보이는 구멍에 지게차 포크가 들어가지 못한다.*

| 속성 | 확인할 질문 |
|---|---|
| 충돌 형상 | 로봇·물체·바닥이 실제로 닿는 모양이 있는가 |
| 질량·관성 | 예상한 움직임이 나오는 현실적인 값인가 |
| 마찰 | 바퀴·컨베이어·물체가 지나치게 미끄러지지 않는가 |
| 관절·구동 | 회전축·제한·고정점이 맞는가 |
| 물리 계산 간격 | 빠른 이동·접촉에서도 안정적인가 |

물리 값을 넣었다고 실제 물체의 물성을 잰 것은 아니다. 12일차의 시스템 식별처럼, 정확해야 하는 값은 현장에서 재서 맞춘다.

## 6. 컨베이어: 움직여 보이는 것과 옮기는 것

### 컨베이어 만들기

컨베이어는 물건을 한 방향으로 옮기는 장비다. Isaac Sim의 컨베이어 도구는 공식 문서에 따르면 강체(rigid body)를 컨베이어로 바꿔 주며, Create > Isaac Sim > Warehouse Items > Conveyor로 컨베이어 속도와 애니메이션을 다루는 OmniGraph 노드를 만든다. 여러 구간으로 된 컨베이어 시스템은 Tools > Conveyor Track Builder로 조립할 수 있다.

![창고 장면에 놓은 파란 컨베이어와 그 위에 올린 상자들.](https://www.sssrobotics.com/images/articles/kit-warehouse-digital-twin/image-02-belt.webp)

*창고 장면에 놓은 파란 컨베이어와 그 위에 올린 상자들.*

### 애니메이션과 운반은 다르다

벨트 표면 무늬가 흘러가는 애니메이션은 "움직이는 것처럼 보이게" 할 뿐이다. 공식 문서도 벨트 움직임을 눈으로 흉내 내려면 타일 텍스처를 컨베이어와 같은 방향·속도로 흘려보내라고 설명하는데, 이것은 겉모습이다. 물건을 실제로 옮기려면 벨트 표면이 물리적으로 물체를 밀어야 하고, 물체와 벨트 사이에 충돌 형상과 마찰이 있어야 한다.

![벨트 무늬는 똑같이 흐르지만, 물리적으로 미는 벨트에서만 상자가 이동한다.](https://www.sssrobotics.com/images/articles/kit-warehouse-digital-twin/diagram-belt.svg)

*벨트 무늬는 똑같이 흐르지만, 물리적으로 미는 벨트에서만 상자가 이동한다.*

| 시험 | 확인할 것 |
|---|---|
| 빈 벨트 | 무늬가 흐르는 방향이 진행 방향과 같은가 |
| 상자 올리기 | 상자가 실제로 진행 방향으로 이동하는가 |
| 속도 | 상자 이동 속도가 설정 속도와 비슷한가 |
| 끝단 | 끝에서 떨어지거나 멈추는 동작이 의도대로인가 |

벨트가 움직여 보이는데 상자가 제자리라면, 상자와 벨트의 충돌 형상, 마찰, 컨베이어 노드가 올바른 Prim에 연결됐는지 본다.

## 7. 미션을 장면 동작에 연결한다

### 창고 미션의 예

미션은 장면 속 로봇·컨베이어·물체가 함께 하는 작업 흐름이다. 예를 들어 "컨베이어로 상자가 도착하면, 로봇이 집어 지정 구역에 놓는다."

```mermaid
flowchart LR
    A["상자 도착 감지"] --> B["로봇 접근"]
    B --> C["집기"]
    C --> D["지정 구역에 놓기"]
    D --> E["결과 기록"]
    E --> A
```

| 단계 | 대상 | 끝났다는 신호 |
|---|---|---|
| 상자 도착 | 컨베이어·센서 | 상자가 감지 위치에 들어옴 |
| 로봇 접근 | 작업 목표 | 로봇이 허용 범위 안에 정지 |
| 집기 | 잡는 자세·놓는 자세 | 상자가 들려 함께 움직임 |
| 놓기 | 목적지 | 상자가 지정 구역 안에 놓임 |
| 종료 | 작업 상태 | 결과·오류 원인 기록 |

18일차에 설계한 상태 기계를 그대로 쓴다. 단계마다 시간 초과, 취소, 재시도, 안전 정지 기준을 정한다.

## 8. 구성 요소끼리의 약속: 이름·좌표·시간

디지털 트윈의 구성 요소(장면, 센서, 로봇, 미션)는 서로 같은 이름 규칙, 좌표, 시간을 써야 한다. 하나라도 어긋나면 "센서는 상자를 봤는데 로봇은 다른 곳으로 간다" 같은 문제가 생긴다. 이 약속을 문서로 적어 두는 것을 인터페이스 명세 또는 데이터 계약이라고 한다.

| 약속할 것 | 예 |
|---|---|
| 좌표 이름 | 지도, 주행거리, 로봇 몸체, 카메라, 손끝 |
| 센서 메시지 | LiDAR, 카메라 영상, 깊이와 그 시각 |
| 명령 통로 | 속도, 관절·궤적, 그리퍼 |
| 물체 이름 대응 | USD Prim 경로 ↔ 인식 모델의 구분 이름 |
| 미션 상태 | 미션 번호, 현재 상태, 결과, 오류 |
| 시간 기준 | 시뮬레이션 시간인지 실제 시간인지 |

ROS 2로 연결한다면 13~14일차의 이름공간·좌표·토픽 형식 규칙이 그대로 이 약속의 일부가 된다.

### 물체 이름 대응이 왜 필요한가

장면에서는 상자가 `/World/Warehouse/Box_017`이라는 경로로 존재하고, 인식 모델은 같은 상자를 "box"로 부른다. 이 둘을 연결해 두어야 "인식 결과가 맞았는지"를 시뮬레이터의 정답과 자동으로 비교할 수 있다.

## 9. Kit 앱으로 묶는다

### 앱으로 묶는 이유

지금까지는 Isaac Sim을 열고, 익스텐션을 하나하나 켜고, 장면을 찾아 열었다. 이 과정을 앱 하나로 묶으면, 누구든 앱을 실행하면 같은 장면·같은 도구·같은 설정으로 시작한다. 8일차에 본 Kit 앱과 스트리밍을 이 창고 트윈에 적용하는 것이다.

| 앱에 담을 것 | 이유 |
|---|---|
| 필요한 익스텐션 목록 | 손으로 켜지 않아도 필요한 기능이 다 켜진다. |
| 시작 장면 경로 | 실행하면 바로 창고가 열린다. |
| 작업 UI | 미션 시작·정지·초기화 버튼, 상태·오류 표시 |
| 에셋 경로 규칙 | 다른 컴퓨터에서도 에셋을 찾는다. |

NVIDIA는 Kit 앱을 만들 때 시작점이 되는 공개 템플릿(kit-app-template)을 제공한다.

### 초기화는 모든 것을 함께 되돌린다

"초기화" 버튼은 로봇 위치, 상자 위치, 컨베이어 상태, 시뮬레이션 시계를 한꺼번에 처음으로 되돌려야 한다. 로봇만 되돌리고 상자는 그대로 두면, 같은 시험을 반복해도 매번 조건이 달라진다.

## 10. 디지털 트윈 검증 계획

"정확한 디지털 트윈"이라는 말은 무엇을, 어느 정도 오차로 맞췄는지 함께 말하지 않으면 평가할 수 없다. 목적에 맞춰 비교할 자료와 지표를 정한다.

| 검증 영역 | 비교할 자료 | 지표 예 |
|---|---|---|
| 모양·배치 | 현장 도면·실측 치수 | 위치·크기 오차 |
| 물리 | 실제 물체 동작 | 속도·접촉·멈추는 위치 차이 |
| 센서 | 실제 센서 기록 | 잡음·측정 범위·프레임 속도 |
| 미션 | 실제 작업 절차 | 완료율·처리 시간·오류 |
| 갱신 | 현장 변경 이력 | 변경 반영까지 걸린 시간, 버전 일치 |

12일차에 진자 하나로 해 본 "측정하고, 차이를 찾고, 모델을 고치는" 과정을 창고 전체로 넓힌 것이 디지털 트윈 검증이다.

## 11. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["창고 장면 만들기·열기"] --> B["계층·단위·경로 확인"]
    B --> C["참조·인스턴스로 선반 정리"]
    C --> D["충돌 형상·물리 값 확인"]
    D --> E["컨베이어 만들고 상자 운반 시험"]
    E --> F["로봇 미션 연결"]
    F --> G["초기화·시작·정지 UI"]
    G --> H["Kit 앱으로 묶기·다른 환경에서 열기"]
```

### 필요 환경

- OS·GPU: Ubuntu 또는 Windows와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1을 기준으로 했다.
- 장면·에셋: Isaac Sim의 Warehouse Creator, 정적 창고 에셋, 컨베이어 에셋(Isaac/Props/Conveyors).
- 앱: NVIDIA의 공개 kit-app-template 저장소로 Kit 앱을 만든다.
- 메뉴 이름과 에셋 위치는 버전마다 다를 수 있으므로 공식 문서를 기준으로 한다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 장면 준비 | Warehouse Creator 또는 공개 창고 장면 열기 | 단위·위쪽 축이 맞고 에셋이 모두 보인다. |
| 2 | 에셋 정리 | 선반을 참조·인스턴스로, 수정은 프로젝트 레이어에 | 원본은 그대로이고 장면이 가볍게 열린다. |
| 3 | 물리 확인 | 충돌 형상 보기, 상자 떨어뜨리기 | 상자가 바닥·선반에 맞게 멈춘다. |
| 4 | 컨베이어 | Create > Isaac Sim > Warehouse Items > Conveyor | 상자를 올리면 진행 방향으로 실제 이동한다. |
| 5 | 미션 | 상자 도착→로봇 접근→집기→놓기 상태 기계 | 단계별 결과가 기록된다. |
| 6 | 초기화 UI | 로봇·상자·컨베이어·시계를 함께 되돌리는 버튼 | 여러 번 반복해도 같은 조건에서 시작한다. |
| 7 | 앱 묶기 | kit-app-template로 앱 생성, 익스텐션·시작 장면 지정 | 다른 환경에서 앱을 실행해도 같은 장면이 열린다. |

⚠️ 컨베이어는 무늬가 흐르는 것으로 판단하지 말고, 상자를 올려 실제로 옮기는지 본다.

⚠️ 내 컴퓨터에서만 확인하지 말고, 에셋 경로가 다른 환경에서도 열리는지 꼭 시험한다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 창고 장면에서 충돌 형상이 없는 Prim을 찾아 주는 스크립트 | 지금 열린 장면을 쓰는지, 인스턴스까지 보는지 | 충돌 형상이 빠진 Prim 경로 목록 |
| 컨베이어 위 상자의 이동 속도를 재서 설정 속도와 비교하는 시험 | 시뮬레이션 시간 기준인지 | 설정 속도 대비 실제 속도 표 |
| 로봇·상자·컨베이어·시계를 함께 초기화하는 익스텐션 버튼 | 모든 요소를 되돌리는지, 끌 때 정리하는지 | 버튼 한 번에 처음 상태로 돌아간다. |

막히면 AI에게 "지금 단계 + OS·Isaac Sim 버전 + 실행한 코드 + 콘솔 에러 메시지 전문"을 함께 주고 물어본다.

## 12. 4주 과정을 돌아보며

| 주차 | 배운 것 | 20일차와의 연결 |
|---|---|---|
| 1주(1~5일차) | 자율로봇 원리, Isaac Sim 로봇 만들기, URDF·OpenUSD 에셋, ROS 2와 SIL·HIL | 로봇 모델과 통신의 기초 |
| 2주(6~10일차) | 영상 인식, 합성 데이터, Kit 스트리밍, Physical AI와 Isaac Lab, 보행 정책 | 센서·데이터·학습 환경 |
| 3주(11~15일차) | 보상 설계, Sim-to-Real, LiDAR·Nav2 다중 로봇, GPU 인식과 Pick & Place | 정책과 자율 제어 |
| 4주(16~20일차) | 로봇팔 제어와 Reach, OpenUSD 작업 부스, 통합 미션, MobilityGen, 창고 디지털 트윈 | 시스템과 데이터의 통합 |

4주 동안 반복해서 나온 생각은 세 가지다. 첫째, 시뮬레이션은 현실을 대신하지 않고 현실로 가는 길을 안전하고 빠르게 만든다. 둘째, 고전적인 방법(제어, 경로 계획, 상태 기계)과 AI(인식, 강화학습)는 서로 대체하지 않고 함께 쓰인다. 셋째, 결과를 믿으려면 무엇을 어떤 조건에서 쟀는지 기록해야 한다.

## 13. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 3D 장면 vs 디지털 트윈 | 비슷하게 생긴 장면은 출발점이고, 트윈은 목적에 맞게 물리·센서·작업까지 대응된다. |
| 시각 메시 vs 충돌 형상 | 보기 위한 세밀한 모양과, 물리 계산용 단순한 모양이다. |
| 컨베이어 애니메이션 vs 운반 | 무늬가 흐르는 것과 물체를 실제로 미는 것은 다르다. |
| 복사 vs 인스턴스 | 복사는 모양을 여러 번 기억하고, 인스턴스는 한 번만 기억한다. |
| 검토 도구 vs 검증 | 변경을 보는 도구는 다시 시험하는 일을 대신하지 않는다. |
| 물리 값 입력 vs 물성 측정 | 값을 넣은 것과 현장에서 잰 것은 다르다. |
| 실습 트윈 vs 검증된 트윈 | 현장 데이터와 비교해 오차를 평가해야 검증된 트윈이다. |

## 14. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 디지털 트윈(digital twin) | 실제 대상을 쓰려는 목적에 맞게 가상으로 옮긴 모델이다. |
| Kit 앱 | 필요한 익스텐션·장면·UI를 묶어 실행하는 Omniverse 기반 앱이다. |
| 인스턴스(instancing) | 반복되는 물체의 모양을 한 번만 기억하고 위치만 여러 개 두는 기법이다. |
| 시각 메시(visual mesh) | 보기 위해 만든 세밀한 모양이다. |
| 충돌 형상(collider) | 물리 계산에 쓰는 단순한 모양이다. |
| 마찰(friction) | 두 면이 서로 미끄러지지 않게 버티는 정도다. |
| 컨베이어 도구 | 강체를 컨베이어로 바꾸고 속도·애니메이션을 다루는 Isaac Sim 기능이다. |
| 데이터 계약(인터페이스 명세) | 구성 요소끼리 쓸 이름·좌표·메시지·시간 규칙을 적은 약속이다. |
| 초기화(reset) | 로봇·물체·장비·시계를 함께 처음 상태로 되돌리는 일이다. |
| 트윈 검증 | 현장 측정 자료와 비교해 트윈의 오차를 평가하는 일이다. |
| kit-app-template | Kit 앱을 만들 때 시작점으로 쓰는 NVIDIA 공개 템플릿이다. |

### 스스로 점검하기

<details>
<summary>겉모습이 비슷한 창고 장면만으로 디지털 트윈이라고 할 수 없는 이유는?</summary>

디지털 트윈은 쓰려는 목적에 맞게 배치·물리·센서·작업 흐름까지 대응되어야 한다. 겉모습만 비슷하면 로봇 동선이나 장비 동작 시험 결과를 믿을 수 없다.

</details>

<details>
<summary>창고 장면에서 참조와 지연 로딩은 각각 어디에 쓰는가?</summary>

공통 로봇·선반·장비처럼 늘 쓰는 에셋은 참조로 재사용하고, 넓은 창고 구역처럼 크고 가끔만 필요한 부분은 지연 로딩으로 필요할 때만 불러온다.

</details>

<details>
<summary>컨베이어 무늬는 흐르는데 상자가 움직이지 않으면 무엇을 확인하나?</summary>

상자와 벨트에 충돌 형상과 마찰이 있는지, 컨베이어 노드가 올바른 벨트 Prim에 연결됐는지 확인한다. 무늬 애니메이션은 겉모습일 뿐 물체를 밀지 않는다.

</details>

<details>
<summary>USD Prim 경로와 인식 모델의 구분 이름을 대응시켜 두는 이유는?</summary>

시뮬레이터가 아는 정답(어느 Prim이 어디 있는지)과 인식 결과를 자동으로 비교해, 인식이 맞았는지 평가할 수 있기 때문이다.

</details>

<details>
<summary>초기화 버튼이 로봇만 되돌리고 상자는 그대로 두면 어떤 문제가 생기나?</summary>

시험을 반복할 때마다 시작 조건이 달라져 결과를 비교할 수 없다. 로봇·상자·컨베이어·시계를 함께 되돌려야 한다.

</details>

<details>
<summary>디지털 트윈이 현실과 맞는다고 말하려면 무엇이 필요한가?</summary>

현장 도면, 실제 물체 동작, 실제 센서 기록, 실제 작업 절차 같은 비교 자료와, 목적에 맞춘 허용 오차가 필요하다. 그 기준으로 오차를 재서 보고해야 한다.

</details>

## 15. 다음 글

다음 글에서는 이 창고를 실제로 만져 본다. 통로 폭을 재고, 단면으로 자르고, 물리를 켜서 상자를 떨어뜨려 본다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편)</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. [Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2](https://www.sssrobotics.com/archive/isaac-sim-first-mobile-robot/)
3. [URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기](https://www.sssrobotics.com/archive/urdf-robot-import-sensors/)
4. [OpenUSD 로봇 에셋 구조와 로봇팔·그리퍼 조립](https://www.sssrobotics.com/archive/openusd-robot-asset-assembly/)
5. [ROS 2 로봇 제어와 SIL·HIL: 시뮬레이션에서 실제 컴퓨터까지](https://www.sssrobotics.com/archive/ros2-sil-hil-robot-control/)

</details>

<details>
<summary>파트 2. 영상 인식과 스트리밍 (6~8편)</summary>

6. [Isaac ROS 영상 분할: 재생 데이터에서 시뮬레이션 카메라까지](https://www.sssrobotics.com/archive/isaac-ros-segmentation-sil/)
7. [HIL과 합성 데이터: 시뮬레이션 인식을 현실에 맞추기](https://www.sssrobotics.com/archive/hil-sdg-domain-gap/)
8. [Omniverse Kit 앱과 WebRTC 스트리밍: 브라우저에서 GPU 시뮬레이션 다루기](https://www.sssrobotics.com/archive/kit-app-streaming-container/)

</details>

<details>
<summary>파트 3. 강화학습과 Sim-to-Real (9~12편)</summary>

9. [Physical AI와 Isaac Lab: 로봇이 배우는 가상 환경 만들기](https://www.sssrobotics.com/archive/physical-ai-isaac-lab-environments/)
10. [로봇 강화학습 과제와 보행 정책: 관찰·행동·보상에서 재생까지](https://www.sssrobotics.com/archive/robot-learning-gait-policies/)
11. [회전 역진자 강화학습: 관찰·행동·에너지 보상과 정책 검증](https://www.sssrobotics.com/archive/rotary-pendulum-reward-policy/)
12. [Reality Gap: 시스템 식별과 도메인 랜덤화, Sim-to-Real 검증](https://www.sssrobotics.com/archive/reality-gap-system-identification-sim-to-real/)

</details>

<details>
<summary>파트 4. 자율주행과 로봇팔 (13~16편)</summary>

13. [Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에서 연결하기](https://www.sssrobotics.com/archive/isaac-sim-ros2-lidar-differential-drive/)
14. [Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지](https://www.sssrobotics.com/archive/nav2-multi-robot-automated-validation/)
15. [GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지](https://www.sssrobotics.com/archive/gpu-perception-pick-place/)
16. [PL-2M 관절 제어와 Reach 강화학습: 에셋부터 목표 도달까지](https://www.sssrobotics.com/archive/pl2m-joint-control-reach-rl/)

</details>

<details>
<summary>파트 5. 디지털 트윈과 작업 통합 (17~22편) · 지금 읽는 글</summary>

17. [OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)
18. [이동·도킹·컵 인식·집기 통합: 로봇 미션을 단계별로 연결하기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/)
19. [MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)
20. Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합 (이 글)
21. [USD Explorer로 창고를 직접 재고 떨어뜨려 보기: 측정·단면·물리 실험](https://www.sssrobotics.com/archive/warehouse-measure-section-physics-experiments/)
22. [Kit 익스텐션으로 창고 배치 도구 만들기: 쌓고, 떨어뜨리고, 길 검사하기](https://www.sssrobotics.com/archive/kit-extension-warehouse-layout-tools/)

</details>

<details>
<summary>파트 6. 합성 데이터와 로봇 AI 평가 (23~25편)</summary>

23. [합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA Isaac Sim — Conveyor Belt Utility](https://docs.isaacsim.omniverse.nvidia.com/latest/assets/asset_utilities/ext_isaacsim_asset_gen_conveyor.html)
- [NVIDIA Isaac Sim 5.1 공식 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/index.html)
- [NVIDIA Omniverse kit-app-template 저장소](https://github.com/NVIDIA-Omniverse/kit-app-template)
- [Learn OpenUSD (NVIDIA)](https://docs.nvidia.com/learn-openusd/latest/index.html)
- [OpenUSD 공식 용어집](https://openusd.org/release/glossary.html)
