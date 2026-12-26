<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df781fb9625dbc031ac092f -->

# URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기

> - **날짜 :** 2026-11-25
> - **내용 :** URDF의 링크와 관절이 Isaac Sim의 USD 로봇으로 어떻게 변환되는지 설명한다. 구동 관절과 수동 관절을 구분하고, 카메라와 라이다를 부착해 움직임과 장애물 감지를 확인하는 과정을 정리한다.

학습일: 2026-11-25

---

## 요약

- URDF는 로봇의 부품(링크)과 부품 사이 움직임(관절)을 설명하는 파일이다.
- Isaac Sim의 URDF Importer는 이 구조를 USD 장면으로 옮기며, 가져온 뒤에는 바닥·관절 구동·주행 속도를 확인해야 한다.
- 센서는 로봇 몸체 링크에 연결해야 로봇과 함께 움직인다. 카메라는 영상을, 라이다는 주변까지의 거리를 얻는다.
- 보이는 장애물에도 충돌 형상이 없으면 PhysX 라이다가 측정하지 못할 수 있다. 준비된 Nova Carter 에셋은 직접 조립한 모델과 비교할 기준이 된다.

**English summary:** This note explains how URDF links and joints become a simulated robot in Isaac Sim. It covers importer choices, joint and drive checks, attaching a camera and lidar to the robot, and the difference between a hand-built imported robot and the preconfigured Nova Carter asset.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

2일차에는 기본 도형으로 몸체와 바퀴를 직접 구성했다. 이번에는 이미 설계된 로봇 설명 파일을 불러와 같은 구조가 어떻게 만들어지는지 본다. 먼저 URDF의 링크와 관절을 이해하고, 가져오기 설정과 물리 검증을 살핀 뒤, 센서를 붙이고 Nova Carter와 비교한다. 코드는 다루지 않으며, 실습 순서는 마지막 로드맵에 모았다.

## 1. URDF는 로봇의 조립 설명서다

로봇을 다른 시뮬레이터나 로봇 소프트웨어에서 재사용하려면 부품의 모양만으로는 부족하다. 어느 부품이 어느 부품에 연결되는지, 관절이 어떤 축으로 움직이는지, 각 부품의 질량이 얼마인지도 함께 표현해야 한다. URDF(Unified Robot Description Format)는 로봇의 구조를 적는 XML 형식이다.

![URDF에서 불러온 Carter 로봇. 차체, 큰 구동 바퀴, 작은 캐스터가 관절로 이어져 있다.](https://www.sssrobotics.com/images/articles/urdf-robot-import-sensors/image-01-carter.webp)

*URDF에서 불러온 Carter 로봇. 차체, 큰 구동 바퀴, 작은 캐스터가 관절로 이어져 있다.*

간단히 말해 링크는 로봇의 부품이고, 관절은 부품끼리 연결되는 방식이다. 바퀴 로봇이라면 차체와 바퀴가 링크가 되고, 바퀴를 회전시키는 연결부가 관절이 된다. 이 관계가 정확해야 시뮬레이터가 로봇의 움직임을 계산할 수 있다.

```mermaid
flowchart LR
    A["URDF: 로봇 구조 설명"] --> B["링크: 몸체와 부품"]
    A --> C["관절: 연결과 움직임"]
    A --> D["모양·질량·관성"]
    B --> E["URDF Importer"]
    C --> E
    D --> E
    E --> F["USD 로봇 장면"]
    F --> G["물리·구동·센서 추가 및 검증"]
```

URDF가 로봇의 모든 것을 자동으로 설명하는 것은 아니다. 가져오는 파일에 무엇이 정의되어 있는지에 따라 센서, 재질, 제어기 설정은 빠져 있을 수 있다. 따라서 가져오기는 완성 버튼이라기보다 구조를 시뮬레이터에서 사용할 수 있도록 옮기는 시작 단계다.

### 링크 안에는 무엇이 들어갈까?

| URDF 요소 | 쉬운 설명 | 왜 필요한가 |
|---|---|---|
| `visual` | 화면에 보일 모양 | 사람이 로봇을 알아보고 자세를 확인한다. |
| `collision` | 다른 물체와 부딪힐 모양 | 바닥·장애물과의 접촉을 물리적으로 계산한다. |
| `inertial` | 질량과 관성 정보 | 힘을 받았을 때 얼마나 쉽게 움직이거나 회전하는지 계산한다. |
| `joint` | 두 링크 사이 연결과 허용 운동 | 바퀴나 팔 관절이 지정된 방식으로만 움직이게 한다. |

화면 모양과 충돌 모양은 달라도 된다. 복잡한 외형을 그대로 충돌 계산에 쓰면 계산량이 커질 수 있다. 그래서 보이는 모양은 자세하게, 충돌 형상은 기능에 필요한 만큼 단순하게 만드는 경우가 많다. 질량·관성의 단위와 값이 틀리면 외형이 멀쩡해 보여도 물리 시뮬레이션이 불안정해질 수 있다.

## 2. 링크와 관절은 나무 구조로 이어진다

URDF에서 각 링크는 관절을 통해 부모 링크와 자식 링크로 연결된다. 이 연결을 따라가면 하나의 뿌리 부품에서 끝 부품까지 나무처럼 이어진다. 예를 들어 Carter 계열 이동로봇은 차체에서 좌우 구동 바퀴와 뒤쪽 캐스터로 연결된다.

```mermaid
flowchart TD
    A["차체 chassis_link"] -->|"회전 관절·구동"| B["왼쪽 바퀴"]
    A -->|"회전 관절·구동"| C["오른쪽 바퀴"]
    A -->|"방향을 따라 도는 관절"| D["캐스터 회전부"]
    D -->|"수동 회전"| E["캐스터 바퀴"]
    A -->|"고정 연결"| F["IMU 기준 링크"]
```

각 관절은 부모와 자식 링크의 이름, 기준 위치와 회전축을 가진다. 축이 잘못되면 바퀴가 옆으로 돌거나, 캐스터가 구르는 대신 엉뚱한 방향으로 꺾인다. `continuous` 관절은 각도 범위 끝에 멈추지 않고 계속 회전하는 관절이며, 일반적인 `revolute` 관절은 회전 범위를 둘 수 있다. `fixed` 관절은 두 링크 사이에 상대 움직임을 허용하지 않는다.

뒤쪽 캐스터는 쇼핑 카트 바퀴처럼 방향을 따라 회전하는 부분과 굴러가는 축이 분리되어 있다. 두 연결 모두 관절이지만, 모터로 구동하는 앞·뒤 바퀴와 달리 캐스터는 주행 중 바닥과 힘에 따라 움직이는 수동 관절이다. 이 구분을 가져오기 설정과 사후 검사에 반영해야 한다.

![continuous는 계속 돌고, revolute는 정해진 범위에서 돌고, fixed는 함께 움직인다.](https://www.sssrobotics.com/images/articles/urdf-robot-import-sensors/diagram-joints.svg)

*continuous는 계속 돌고, revolute는 정해진 범위에서 돌고, fixed는 함께 움직인다.*

## 3. URDF Importer가 USD에서 맡는 일

URDF Importer는 URDF의 링크·관절 관계, 모양 파일 참조, 물리 속성 등을 읽고 Isaac Sim 장면의 USD 구성요소로 변환한다. 직접 모든 링크를 만들고 관절을 하나씩 연결하지 않아도 되어, 이미 설계된 로봇을 시뮬레이션에 넣기 편리하다.

| 가져오기 선택 | 의미 | 이동로봇에서의 판단 |
|---|---|---|
| Moveable Base | 뿌리 링크가 장면에서 움직일 수 있음 | 바퀴 로봇처럼 바닥 위를 이동할 때 선택한다. |
| Static Base | 뿌리 링크를 고정 | 책상에 고정된 로봇팔처럼 베이스가 움직이지 않을 때 선택한다. |
| Velocity drive | 목표 회전 속도를 따라가도록 구동 | 속도 명령으로 제어하는 바퀴 관절에 사용한다. |
| Position drive | 목표 위치나 각도를 따라가도록 구동 | 목표 각도로 조절하는 조향·팔 관절에 사용한다. |
| None drive | 임포터에서 위치·속도 구동을 지정하지 않음 | 토크 제어나 외부 제어를 계획한 관절에 쓰일 수 있다. |

이동식 베이스를 Static으로 가져오면 바퀴를 돌려도 차체가 고정된 것처럼 보일 수 있다. 반대로 움직이면 안 되는 로봇팔 베이스를 Moveable로 두면 전체 팔이 떠밀리거나 넘어질 수 있다. 관절도 목적에 맞춰야 한다. 바퀴 속도 명령을 쓸 계획이면 해당 관절을 Velocity로 가져오고, 움직이지 않아야 하는 캐스터 연결을 구동 관절로 지정하지 않는다.

Importer는 URDF를 USD로 바꾸지만, 가져온 결과가 물리적으로 맞는지는 직접 확인해야 한다. Stage에서 링크와 관절이 예상한 계층으로 생겼는지, 몸체가 움직일 수 있는지, 바퀴 축과 캐스터 축이 올바른지, 드라이브가 의도한 관절에 붙었는지 확인한다. 오류나 경고가 있으면 Output Log를 확인한다.

## 4. 가져온 로봇을 먼저 안전한 속도로 검증한다

불러온 직후 키보드로 몰아보면 어디가 잘못되었는지 구분하기 어렵다. 먼저 바닥 위에 로봇을 안정적으로 놓고, 관절을 하나씩 검사한 다음 낮은 속도로 전체 이동을 확인한다.

### 바퀴 관절부터 확인하는 이유

두 바퀴의 축과 구동 방향이 맞지 않으면 똑바로 가라는 명령에도 로봇이 회전하거나 제자리에서 비틀릴 수 있다. 수업 자료에서는 Carter 바퀴 반지름 0.24m, 바퀴 중심 간격 약 0.62m를 사용했다. 원래 링크 위치에서 측정한 간격은 약 0.628m이며, 예제 제어기에는 0.62m를 입력했다. 이 값은 그 모델에 대한 예시다. 다른 로봇에서는 URDF의 치수나 가져온 USD의 좌표를 확인한다.

바퀴를 각각 저속으로 돌려 축을 확인하고, 두 바퀴를 같은 속도로 돌려 직진하는지 본다. 한쪽만 돌려도 예상대로 방향이 바뀌는지 살핀다. 그 후 차동 제어기(Differential Controller)가 목표 선속도·회전속도를 좌우 바퀴의 회전 속도로 바꾸게 연결한다. 마지막으로 최대 선속도와 회전속도를 제한한다.

수업 예제에서는 제어기 속도 제한을 선속도 0.5m/s, 회전속도 0.5rad/s로 맞췄다. 이는 교육용 Carter 장면의 시연값이며, 모든 이동로봇에 안전한 보편 설정이라는 뜻은 아니다. 로봇의 크기, 관성, 마찰과 시험 공간에 맞춰 낮게 시작한다.

### 차동구동에서 무엇을 확인해야 하는가?

차동구동은 좌우 바퀴 속도 차이로 로봇의 회전을 만든다. 직진 명령은 양쪽 바퀴가 같은 방향과 비슷한 속도로 돌아야 한다. 좌회전 명령은 왼쪽 바퀴가 오른쪽보다 느려지거나, 제자리 회전이면 양쪽 방향이 반대가 된다.

수업용 Isaac Sim 5.1 장면에서 제어기 창의 Left/Right 관절 이름과 실제 좌우 동작이 일치하지 않는 문제가 기록되어 있다. 그 자료는 관절 이름을 창의 칸과 서로 바꾸어 연결하는 방식으로 해결했다. 이는 특정 버전·예제의 관찰 결과다. 다른 환경에서 무조건 칸을 바꾸지 말고, 정지 상태에서 작은 회전 명령을 넣어 어느 방향으로 도는지 검증해야 한다.

## 5. 센서는 몸체 링크에 붙여야 한다

센서는 로봇이 움직일 때 함께 움직여야 한다. 그래서 카메라와 라이다를 장면의 바닥이나 World 아래에 따로 두지 않고, 센서를 장착할 차체 링크의 자식으로 둔다. 이 연결은 좌표를 쉽게 이해하고 관리하게 한다. 관절이 있는 센서 암은 별도의 관절로 연결하지만, 일반적인 고정 카메라·라이다는 차체에 고정된 센서로 취급한다.

```mermaid
flowchart TD
    A["차체 링크"] --> B["고정된 센서 기준 위치"]
    B --> C["RGB 카메라"]
    B --> D["2D 라이다"]
    A --> E["움직임·방향 변화"]
    E --> F["센서도 차체와 함께 이동"]
    C --> G["영상: 모양과 색 정보"]
    D --> H["거리: 방향별 측정값"]
```

센서의 위치와 방향은 부모 링크 기준 좌표로 지정한다. 차체 앞을 바라보게 하려면 로봇의 전방 축, Isaac Sim 카메라의 기본 시선 축, 회전 순서를 함께 고려해야 한다. 수업의 카메라 회전값 `(90, -90, 0)`은 해당 Carter 장면에서 사용한 값일 뿐, 새 로봇에 그대로 복사하는 만능 자세는 아니다. 카메라 화면에서 로봇 전방이 실제로 영상의 앞쪽을 향하는지 확인한다.

### 카메라와 라이다는 서로 다른 질문에 답한다

| 센서 | 주로 얻는 정보 | 단독 사용 시 한계 |
|---|---|---|
| RGB 카메라 | 색, 윤곽, 물체의 시각적 모습 | 영상만으로 거리를 직접 얻기 어렵다. |
| 2D 라이다 | 한 평면에서 주변 물체까지의 거리 | 물체의 색이나 시각적 정체를 직접 알기 어렵다. |
| 3D 라이다 | 여러 높이와 방향의 공간 거리 | 데이터가 많고 계산·처리 비용이 늘 수 있다. |

카메라는 “무엇이 보이는가”에 강하고 라이다는 “어느 방향에 얼마나 가까운 물체가 있는가”를 측정하는 데 강하다. 자율주행 로봇은 두 센서 또는 다른 센서의 정보를 합쳐 물체와 위치를 더 안정적으로 추정한다.

![왼쪽은 라이다 광선이 물체에 닿은 모습, 오른쪽은 같은 로봇의 카메라가 본 장면이다.](https://www.sssrobotics.com/images/articles/urdf-robot-import-sensors/image-02-sensors.webp)

*왼쪽은 라이다 광선이 물체에 닿은 모습, 오른쪽은 같은 로봇의 카메라가 본 장면이다.*

### 보이는 장애물과 감지되는 장애물은 다를 수 있다

장면의 큐브는 화면에 보이는 Mesh만 있을 수 있다. PhysX 라이다가 물리 충돌 형상을 기준으로 광선을 계산하는 설정이라면, 장애물에 Collider가 없을 때 레이저가 물체를 통과한 것처럼 보일 수 있다. 장애물에 물리 충돌 형상을 추가하고 다시 실행해 측정 선이 물체에서 끝나는지 확인한다.

![충돌 형상이 없는 큐브는 화면에 보여도 PhysX 라이다의 광선이 지나친다.](https://www.sssrobotics.com/images/articles/urdf-robot-import-sensors/diagram-collider.svg)

*충돌 형상이 없는 큐브는 화면에 보여도 PhysX 라이다의 광선이 지나친다.*

수업에서 다룬 PhysX 라이다와 미리 만들어진 Nova Carter의 RTX 라이다는 같은 방식으로 동작하지 않는다. PhysX 라이다 예제에서는 물리 충돌 형상이 중요하다. RTX 라이다는 렌더링 기반 센서로 다른 장면·재질 조건을 사용한다. 어떤 센서인지 먼저 확인한 뒤 감지 결과를 해석한다.

## 6. 직접 조립한 Carter와 준비된 Nova Carter

직접 URDF를 불러와 센서를 붙이면 로봇 구조와 설정을 배우기 좋다. 이미 완성된 Nova Carter 에셋을 사용하면 반대로 복잡한 센서 구성과 ROS 2 연결이 어떻게 구성되는지 살펴보기 좋다. 둘은 목적이 다르다.

| 구분 | URDF로 가져온 Carter 예제 | 준비된 Nova Carter 에셋 |
|---|---|---|
| 학습 초점 | 링크·관절·구동·센서를 직접 확인 | 실제 플랫폼에 가까운 복합 에셋의 구조 관찰 |
| 시작 상태 | URDF를 임포트하고 물리와 센서를 구성 | 선택한 에셋 variant에 따라 물리·센서가 준비됨 |
| 센서 구성 | 카메라와 PhysX 2D 라이다를 단계별로 부착 | 여러 카메라·IMU·RTX 라이다가 포함될 수 있음 |
| 활용 시점 | URDF 변환과 구성 원리를 배울 때 | Isaac Sim의 기존 로봇·ROS 2 예제를 빠르게 살필 때 |

NVIDIA Isaac Sim의 Nova Carter는 선택한 USD와 variant에 따라 센서와 물리 구성이 달라질 수 있다. 문서에 소개된 ROS 2 샘플은 센서와 ROS 2 Action Graph가 구성되어 있는 자산으로, 기본 Nova Carter USD와 구분된다. 따라서 “Nova Carter”라는 이름만 보고 센서가 모두 들어 있다고 단정하지 말고, Stage 구조와 자산 설명을 확인한다.

## 7. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["공개 URDF 로봇 모델 준비"] --> B["URDF 구조와 치수 확인"]
    B --> C["Isaac Sim URDF Importer로 변환"]
    C --> D["베이스·구동 방식 선택"]
    D --> E["바닥 위에서 관절과 저속 주행 확인"]
    E --> F["차동구동과 속도 제한 구성"]
    F --> G["차체 링크에 카메라·라이다 부착"]
    G --> H["장애물 충돌체와 센서 감지 확인"]
    H --> I["준비된 Nova Carter와 구성 비교"]
```

### 필요 환경

- OS: Isaac Sim을 지원하는 Ubuntu 환경. 수업 자료는 Ubuntu 24.04를 기준으로 했다.
- Isaac Sim: URDF Importer와 Robotics 예제를 사용할 수 있는 설치. 수업 실습은 5.1 기준이며 GUI 메뉴 이름은 다른 버전에서 다를 수 있다.
- ROS 2: 이번 글의 URDF 가져오기와 센서 확인은 ROS 2 없이도 시작할 수 있다. ROS 2 노드에서 URDF를 직접 받거나 센서 토픽을 발행하는 확장 단계에서는 Isaac Sim·ROS 2 호환성과 Bridge 설정을 확인한다.
- GPU: Isaac Sim 지원 GPU와 드라이버가 필요하다. 세부 최소 사양은 설치할 Isaac Sim 버전의 공식 요구사항을 확인한다.
- 모델: 수업 배포 파일 대신 Isaac Sim에 포함된 공개 URDF Importer/Robotics 예제 또는 라이선스와 파일 의존성이 명확한 공개 로봇 설명 패키지를 사용한다.

### 핵심 단계

| 순서 | 목적 · 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1. 모델 고르기 | 공개된 URDF와 참조 Mesh를 함께 구한다. 처음에는 Isaac Sim에 포함된 Franka URDF 예제로 Importer 작동을 익히거나, Robotics Examples의 Nova Carter URDF 예제를 사용한다. | URDF가 참조하는 Mesh 파일을 찾을 수 있고 모델의 공개 조건을 확인했다. |
| 2. URDF 읽기 | 링크 이름, 관절 부모·자식, 회전축, 질량·관성, `visual`과 `collision`을 확인한다. | 뿌리 링크와 움직이는 관절, 고정·수동 관절을 구분할 수 있다. |
| 3. Importer 열기 | Isaac Sim의 URDF Importer에서 URDF를 선택한다. 필요하면 Extension Manager에서 Importer 확장을 확인한다. | 가져오기 옵션 화면에 로봇 링크와 관절 구성이 나타난다. |
| 4. 베이스 지정 | 이동 로봇은 Moveable Base, 고정 설치 로봇팔은 Static Base로 설정한다. | 가져온 USD에서 베이스가 의도한 대로 움직이거나 고정된다. |
| 5. 관절 구동 지정 | 속도 제어할 바퀴는 Velocity, 위치 제어할 관절은 Position으로 설정한다. 수동 관절이나 토크 제어 대상은 제어 방식에 맞춘다. | 구동하지 않을 캐스터가 모터처럼 끌려가지 않고 바퀴 관절에 속도를 줄 수 있다. |
| 6. 가져와 저장 | 쓰기 가능한 개인 작업 폴더를 출력 경로로 정해 USD를 생성하고 Stage에 로봇을 추가한다. | Stage에 로봇 계층과 joints가 생기고, USD 파일이 저장된다. |
| 7. 바닥과 관절 검사 | 바닥을 추가하고 바퀴가 닿도록 높이를 조정한다. 좌우 바퀴·캐스터의 축과 Body 0/Body 1을 살핀다. | Play 후 로봇이 바닥에 안정적으로 놓이고 관절축이 설계와 맞는다. |
| 8. 저속 주행 | 각 바퀴를 낮은 속도로 시험한 뒤 차동 제어기를 구성한다. 선속도·회전속도 제한을 낮게 둔다. | 직진 입력은 앞으로, 회전 입력은 예상한 방향으로 움직인다. |
| 9. 센서 부착 | 차체 링크 아래에 RGB 카메라와 2D 라이다를 추가하고 각 센서의 위치·방향을 지정한다. | 로봇을 움직여도 센서가 차체와 함께 이동하고 카메라 방향이 맞다. |
| 10. 장애물 검사 | 시각적 Mesh와 충돌체가 있는 장애물을 배치해 카메라 영상과 라이다 표시를 비교한다. | 카메라 영상에 장애물이 보이고 PhysX 라이다의 측정선이 충돌 형상에서 끝난다. |
| 11. 기준 에셋 비교 | 준비된 Nova Carter USD를 별도 Stage에 불러와 링크 계층, 센서 배치, 물리 구성을 확인한다. | 직접 만든 모델에서 무엇을 수동으로 구성했는지 말할 수 있다. |

Isaac Sim 5.1 공식 URDF 튜토리얼은 Importer 확장에 포함된 Franka URDF와 Robotics Examples의 Nova Carter URDF 예제를 소개한다. 처음부터 직접 모델 파일을 작성할 필요는 없다. 수업 코드나 배포된 Carter 파일은 공개 글에 첨부하지 않고, 공개 예제와 공식 다운로드 경로를 사용한다.

GUI 메뉴 명칭과 위치는 설치된 빌드에 따라 달라질 수 있으며 여기서 현재 로컬 GUI를 직접 실행해 확인하지 않았다. 오류 발생 시 현재 단계, Isaac Sim 버전, Stage 계층, 선택한 Importer 설정과 오류 메시지 전문을 기록하고 원인을 확인한다.

## 8. 헷갈리기 쉬운 점

| 비슷한 항목 | 구분 |
|---|---|
| URDF vs USD | URDF는 로봇 구조를 기술하는 설명 형식이고, USD는 Isaac Sim에서 장면과 에셋을 표현·조합하는 형식이다. Importer가 둘 사이를 변환한다. |
| Link vs Joint | Link는 강체 부품, Joint는 링크 사이에 허용할 움직임과 연결 관계다. |
| Visual vs Collision | 화면에 보이는 형상과 접촉·충돌 계산에 쓰는 형상이다. |
| Moveable Base vs Static Base | 로봇의 뿌리 링크를 움직이게 할지 고정할지 정한다. |
| Velocity vs Position Drive | 관절 속도를 목표로 할지 관절 위치를 목표로 할지 정한다. |
| 구동 관절 vs 수동 관절 | 모터 명령을 받는 관절과 외력에 따라 움직이는 관절이다. |
| PhysX LiDAR vs RTX LiDAR | 충돌 형상을 사용하는 레이캐스트 방식과 렌더링 기반 센서다. 장애물 감지 조건도 다르다. |
| Nova Carter 기본 USD vs ROS 샘플 USD | 자산 variant와 ROS Action Graph 포함 여부가 다를 수 있다. 파일 경로·구성 설명을 확인해야 한다. |

## 9. 핵심 용어 정리

| 용어 | 한 줄 정의 |
|---|---|
| URDF | ROS에서 널리 쓰는 로봇 구조 설명 XML 형식 |
| Link | 차체·바퀴처럼 로봇을 이루는 강체 부품 |
| Joint | 두 링크를 연결하고 상대 움직임을 정의하는 관절 |
| Parent / Child | 관절 연결의 기준이 되는 상위 링크와 연결되는 하위 링크 |
| Visual | 화면에 표시되는 로봇 형상 |
| Collision | 물리 접촉 계산에 쓰이는 형상 |
| Inertial | 링크의 질량과 회전 관성 정보 |
| URDF Importer | URDF 모델을 Isaac Sim의 USD 장면으로 변환하는 도구 |
| Moveable Base / Static Base | 이동 가능한 베이스 / 고정된 베이스 설정 |
| Velocity Drive / Position Drive | 목표 속도 / 목표 위치를 따르는 관절 구동 방식 |
| Differential Controller | 이동·회전 속도를 좌우 바퀴 속도로 변환하는 제어기 |
| Sensor Mount | 카메라·라이다를 차체에 연결하는 기준 위치 또는 지지 구조 |
| PhysX LiDAR | 물리 충돌 형상에 대한 광선 교차로 거리를 구하는 센서 방식 |
| RTX LiDAR | 렌더링 파이프라인 기반 라이다 센서 방식 |
| Nova Carter | 시뮬레이션에서 사용할 수 있는 Carter 계열 이동로봇 에셋 |

### 스스로 점검하기

<details>
<summary>1. URDF에서 Link와 Joint는 각각 무엇을 설명하는가?</summary>

Link는 차체나 바퀴처럼 로봇을 이루는 부품을 설명한다. Joint는 부품 사이 연결과 허용되는 운동을 설명한다.

</details>

<details>
<summary>2. `visual`과 `collision`을 따로 두는 이유는 무엇인가?</summary>

화면에 보이는 세밀한 모양과 빠른 물리 충돌 계산에 필요한 모양은 목적이 다르기 때문이다. 충돌 형상을 단순화하면 계산을 줄일 수 있다.

</details>

<details>
<summary>3. 바퀴 달린 이동 로봇을 가져올 때 어떤 베이스 설정이 필요한가?</summary>

차량 전체가 장면에서 이동해야 하므로 Moveable Base를 선택한다. 고정 설치된 로봇팔 베이스라면 Static Base가 보통 적절하다.

</details>

<details>
<summary>4. 바퀴와 캐스터 관절을 같은 방식으로 구동하면 안 되는 이유는?</summary>

바퀴는 모터의 속도 명령을 받아 추진력을 만드는 구동 관절이다. 캐스터는 주행 방향에 따라 자유롭게 정렬되는 수동 관절이므로 임의의 구동을 주면 자연스럽게 따라 돌지 못할 수 있다.

</details>

<details>
<summary>5. 가져오기가 끝났는데 로봇이 움직이지 않으면 무엇을 확인할까?</summary>

베이스가 Moveable인지, 바퀴 링크와 관절이 연결되어 있는지, 회전축과 구동 모드가 맞는지, 관절에 목표 속도가 전달되는지, 로봇이 바닥에 놓였는지 순서대로 확인한다.

</details>

<details>
<summary>6. 센서를 World 아래에 두는 것과 차체 링크 아래에 두는 차이는?</summary>

World 아래에 두면 로봇이 이동해도 센서는 장면에 남을 수 있다. 차체 링크 아래 두면 센서의 위치와 방향이 차체 좌표를 따라 움직인다.

</details>

<details>
<summary>7. 장애물이 화면에 보이는데 PhysX 라이다에 잡히지 않는 이유는?</summary>

화면 형상만 있고 충돌체가 없을 수 있다. 사용 중인 라이다가 충돌 형상을 참조하는지 확인하고, PhysX 라이다라면 장애물 Collider를 확인한다.

</details>

<details>
<summary>8. 준비된 Nova Carter를 사용하면 URDF Importer를 배울 필요가 없는가?</summary>

아니다. 준비된 자산은 바로 시뮬레이션을 시작할 때 유용하고, Importer는 다른 로봇 모델을 직접 가져와 구성할 때 필요하다. 둘을 비교하면 사전 구성과 수동 설정의 차이를 이해할 수 있다.

</details>

## 10. 다음 글

4일차에는 UR10e 로봇팔과 그리퍼를 OpenUSD 에셋으로 구성한다. 로봇 모델을 가져오는 과정에서 만든 링크·관절 이해를 확장해, 부품을 재사용하고 설정을 분리하는 에셋 구조를 살펴본다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편) · 지금 읽는 글</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. [Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2](https://www.sssrobotics.com/archive/isaac-sim-first-mobile-robot/)
3. URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기 (이 글)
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
<summary>파트 5. 디지털 트윈과 작업 통합 (17~22편)</summary>

17. [OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)
18. [이동·도킹·컵 인식·집기 통합: 로봇 미션을 단계별로 연결하기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/)
19. [MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)
20. [Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합](https://www.sssrobotics.com/archive/kit-warehouse-digital-twin/)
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

- NVIDIA DLI Robotics Foundations, Day 03: Ingesting Robot Assets and Simulating Your Robot in Isaac Sim (개념과 순서 참고. 실습 코드·강의 이미지·강사 측정값은 재배포하지 않음)
- [NVIDIA Isaac Sim 5.1 — Tutorial: Import URDF](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/importer_exporter/import_urdf.html)
- [NVIDIA Isaac Sim 5.1 — URDF Importer Extension and options](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/importer_exporter/ext_isaacsim_asset_importer_urdf.html)
- [NVIDIA Isaac Sim 5.1 — Nova Carter asset and sensor configurations](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/assets/nova_carter_landing_page.html)
- [NVIDIA Isaac Sim 5.1 — Robot asset structure](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/robot_setup/asset_structure.html)
