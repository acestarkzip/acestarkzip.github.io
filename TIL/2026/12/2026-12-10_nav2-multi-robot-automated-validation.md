<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df78111bbb2c4aa999dca1b -->

# Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지

> - **날짜 :** 2026-12-10
> - **내용 :** 로봇이 지도 위에서 스스로 길을 찾아 목표까지 가는 자율주행 소프트웨어 Nav2의 구조를 설명한다. 창고 지도를 준비하고 두 Carter 로봇을 각자 주행시킨 뒤, 시뮬레이터를 ROS 2로 제어해 도착 여부를 자동으로 시험하는 흐름을 초보자 눈높이로 정리한다.

학습일: 2026-12-10

---

## 요약

- 13일차까지는 사람이 속도 명령을 직접 보냈다. Nav2는 "어디로 가라"는 목표만 받으면 길을 찾고 속도 명령을 스스로 계산하는 자율주행 소프트웨어 묶음이다.
- Nav2가 길을 찾으려면 공간을 칸으로 나눠 벽과 빈 곳을 표시한 지도(점유 격자 지도, occupancy map)와, 그 지도 위에서 로봇의 현재 위치가 필요하다.
- 로봇 두 대가 같은 창고를 달리려면 13일차의 이름공간 규칙을 지도·위치·목표 명령까지 넓혀 로봇마다 따로 연결해야 한다.
- 시뮬레이터를 ROS 2 명령으로 멈추고, 초기화하고, 다시 실행할 수 있으면 같은 주행 시험을 사람 손 없이 반복할 수 있다. 이것이 소프트웨어 자동 시험(SIL)의 바탕이 된다.

**English summary:** This note explains how Nav2 turns a goal pose into a planned path and velocity commands, using an occupancy map and localization. It extends the two-robot setup from Day 13 to multi-robot navigation in a warehouse, and shows how ROS 2 Simulation Interfaces let a test script reset, play, and step the simulator for repeatable software-in-the-loop (SIL) navigation tests.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

13일차에는 시뮬레이터 로봇이 LiDAR 데이터를 ROS 2로 보내고, ROS 2의 속도 명령으로 움직이게 했다. 로봇 두 대의 통신도 이름공간으로 나눴다. 이번에는 사람이 속도를 정해 주는 단계를 넘어, 로봇이 지도 위의 목표까지 스스로 가게 한다.

1~3절에서 Nav2가 해결하는 문제와 지도, 내부 구성을 본다. 4~6절은 한 대에서 두 대로 넓혀 가는 순서와 두 로봇이 부딪히지 않게 하는 문제다. 7~8절은 시뮬레이터를 ROS 2로 제어해 주행 시험을 자동으로 반복하는 방법이다. 9절에서 문제가 생겼을 때 어디부터 볼지 정리하고, 10절의 실습 로드맵으로 마무리한다.

## 1. Nav2는 "어디로 갈지"만 받고 "어떻게 갈지"는 스스로 정한다

### 속도 명령을 직접 보내는 방식의 한계

13일차처럼 `/cmd_vel`에 속도를 직접 보내면, 사람이 "앞으로 0.2m/s, 이제 왼쪽으로" 하는 식으로 매 순간 명령을 정해야 한다. 창고 끝 선반까지 가려면 벽을 피해 몇 번 돌지, 언제 멈출지를 모두 사람이 판단해야 한다. 로봇이 스스로 움직인다고 할 수 없다.

### Nav2가 대신 하는 일

Nav2(Navigation 2)는 ROS 2에서 이동로봇 자율주행에 쓰는 소프트웨어 묶음이다. 목표 위치와 방향(목표 자세, goal pose)만 주면 다음 일을 스스로 한다.

1. 지도 위에서 지금 내가 어디 있는지 추정한다(위치 추정, localization).
2. 목표까지 벽을 피해 가는 길을 계산한다(경로 계획, planning).
3. 그 길을 따라가도록 매 순간 속도 명령을 만든다(경로 추종 제어, control).
4. 막히면 잠시 물러나거나 다시 계획한다(복구 동작, recovery).

1일차에 본 자율로봇의 흐름 "인식 → 위치 추정 → 경로 계획 → 제어"를 ROS 2 프로그램들로 실제로 구현해 둔 것이 Nav2다.

```mermaid
flowchart LR
    A["지도·목표 위치"] --> B["Nav2 경로 계획"]
    C["LiDAR·현재 위치"] --> B
    B --> D["속도 명령 /cmd_vel"]
    D --> E["차동 구동 바퀴"]
    E --> F["로봇이 움직임"]
    F --> C
```

### Nav2가 잘 동작하기 위한 전제

Nav2는 결과를 보장하는 마법 상자가 아니다. 지도가 실제 장면과 맞지 않거나, 로봇 크기(외곽선, footprint) 설정이 틀리거나, 센서 좌표가 어긋나면 엉뚱한 길을 계획하거나 벽에 붙어 멈춘다. 그래서 13일차에 확인한 LiDAR·좌표·속도 명령 연결이 먼저 정상이어야 한다.

## 2. 지도: 공간을 칸으로 나눠 벽과 빈 곳을 표시한다

### 점유 격자 지도란

점유 격자 지도(occupancy map)는 바닥을 바둑판처럼 작은 칸으로 나누고, 칸마다 "막혔다 / 비었다 / 모른다"를 적어 둔 지도다. 경로 계획기는 이 지도를 보고 빈 칸을 이어 목표까지 가는 길을 찾는다.

| 칸의 상태 | 뜻 | 주행할 때 |
|---|---|---|
| 점유(occupied) | 벽이나 장애물이 있다고 판단한 칸 | 지나갈 수 없다. |
| 비점유(free) | 비어 있다고 확인한 칸 | 로봇 크기만큼 여유가 있으면 지나간다. |
| 미지(unknown) | 아직 관측하지 못한 칸 | 설정에 따라 피하거나 조심해서 지나간다. |

![왼쪽은 창고 장면에서 만든 점유 격자 지도, 오른쪽은 장애물 둘레에 비용을 매긴 화면이다.](https://www.sssrobotics.com/images/articles/nav2-multi-robot-automated-validation/image-01-map.webp)

*왼쪽은 창고 장면에서 만든 점유 격자 지도, 오른쪽은 장애물 둘레에 비용을 매긴 화면이다.*

### 지도에서 꼭 확인할 값

지도는 그림 파일과 설정 파일(YAML)로 이루어진다. 설정 파일에는 한 칸이 실제로 몇 미터인지(해상도), 그림의 어느 점이 실제 좌표의 원점인지(원점, origin)가 들어 있다. 이 값이 틀리면 지도 위의 벽과 실제 장면의 벽이 어긋나고, 로봇은 실제로는 빈 통로를 막힌 곳으로 생각하거나 그 반대가 된다.

### Isaac Sim에서 지도 만들기

Isaac Sim은 장면에서 직접 점유 격자 지도를 만드는 확장 기능(Occupancy Map)을 제공한다. 공식 다중 로봇 튜토리얼은 Tools > Robotics의 Occupancy Map 확장으로 지도를 만들고, Carter의 LiDAR 높이에 맞춰 높이 상한을 0.62m로 정한다. 지도를 만들 때 높이 범위를 정하는 이유는, 로봇 센서가 보지 못하는 높이의 물체(천장, 높은 선반 윗부분)까지 장애물로 넣으면 실제와 다른 지도가 되기 때문이다.

⚠️ 지도 그림을 크게 확대해서 벽이 보인다고 정합이 확인된 것은 아니다. 로봇의 시작 위치를 지도에 놓고, LiDAR 점이 지도 위 벽과 겹치는지 RViz2에서 직접 본다.

## 3. Nav2 안에는 역할이 다른 프로그램들이 함께 돈다

Nav2는 하나의 프로그램이 아니라 여러 ROS 2 서버가 역할을 나눠 맡는다.

| 구성 요소 | 하는 일 | 비유 |
|---|---|---|
| 지도 서버(map server) | 점유 격자 지도를 다른 프로그램에 제공한다. | 지도책 |
| 위치 추정(localization) | 지도 위에서 로봇의 현재 위치를 추정한다. | "지금 여기" 표시 |
| 비용 지도(costmap) | 장애물과 로봇 크기를 반영해 "가기 쉬운 곳·어려운 곳"을 점수로 나타낸다. | 위험 구역에 색칠한 지도 |
| 경로 계획기(planner) | 목표까지의 전체 길을 계산한다. | 내비게이션의 경로 안내 |
| 제어기(controller) | 계산된 길을 따라가도록 매 순간 속도를 정한다. | 운전대와 페달 |
| 복구 동작(behavior) | 막혔을 때 회전·후진·대기 같은 행동을 한다. | 막히면 잠시 후진 |
| 수명 관리자(lifecycle manager) | 위 프로그램들을 순서대로 켜고 준비 상태를 관리한다. | 출발 전 점검표 |

### 비용 지도는 왜 따로 있나

지도에는 "벽이 있다/없다"만 있다. 하지만 로봇은 크기가 있으므로 벽에 딱 붙어 지나갈 수 없다. 비용 지도는 벽 주변에 로봇 크기만큼 "들어가면 안 되는 띠"를 두르고, 그 바깥에도 "가능하면 피할 곳"을 점수로 매긴다. 그래서 경로가 통로 한가운데로 잡힌다. LiDAR로 새로 본 장애물(지도에 없던 상자)도 비용 지도에 실시간으로 더해진다.

![벽 정보만 보면 로봇 몸이 모서리에 걸리고, 비용을 두르면 떨어져서 지나간다.](https://www.sssrobotics.com/images/articles/nav2-multi-robot-automated-validation/diagram-costmap.svg)

*벽 정보만 보면 로봇 몸이 모서리에 걸리고, 비용을 두르면 떨어져서 지나간다.*

### 켜졌는지 확인하는 법

Nav2를 실행하는 명령(launch)이 오류 없이 끝나도, 내부 프로그램이 모두 "준비 완료(active)" 상태라는 보장은 없다. 목표를 받는 창구(navigate_to_pose 액션)가 있는지 확인한다.

```bash
ros2 node list
ros2 action list -t
ros2 topic list -t
```

ROS 2의 액션(action)은 "목표를 보내고 → 진행 상황을 받고 → 결과를 받는" 긴 작업용 통신이다. 주행처럼 몇십 초 걸리는 일에 쓴다. 13일차의 토픽이 "계속 흘려보내는 방송"이라면, 액션은 "부탁하고 결과를 받는 심부름"에 가깝다.

## 4. 한 대로 먼저 목표 주행을 확인한다

두 로봇을 바로 띄우면 문제가 생겼을 때 원인을 찾기 어렵다. 한 대로 먼저 확인한다.

1. 로봇의 시작 위치를 지도 위에 맞춘다. 위치 추정이 시작 위치를 모르면 엉뚱한 곳에서 출발한 것으로 생각한다.
2. 가까운 통로 끝에 목표를 하나 준다. 처음부터 먼 곳이나 지도 밖을 목표로 주면 실패해도 원인을 알기 어렵다.
3. RViz2에서 계획된 경로가 벽을 뚫지 않는지 본다.
4. 주행 중 LiDAR 점과 비용 지도가 함께 갱신되는지 본다.
5. 끝나면 성공·실패 결과와 실제 최종 위치를 기록한다.

| 확인 시점 | 볼 것 |
|---|---|
| 목표 보내기 전 | 지도 좌표 기준, 시작 위치, 목표 위치·방향 |
| 경로가 생긴 직후 | 경로가 통로 가운데로 잡혔는지, 벽을 통과하지 않는지 |
| 주행 중 | LiDAR 반응, 비용 지도, 속도 명령 |
| 끝난 뒤 | 성공·취소·실패 결과, 목표와 실제 최종 위치의 차이 |

"목표에 도착했다"는 판단은 Nav2의 결과 메시지와 실제 최종 위치를 함께 봐야 한다. 결과는 성공인데 실제 위치가 목표에서 꽤 떨어져 있다면, 도착 허용 오차 설정이나 위치 추정을 의심한다.

## 5. 두 대로 넓히기: 이름공간을 지도·위치·목표까지

### 로봇마다 Nav2가 하나씩 돈다

두 로봇은 각자 위치를 추정하고 각자 길을 계획해야 한다. 그래서 Nav2도 로봇마다 하나씩 실행한다. 이때 13일차의 이름공간 규칙을 그대로 이어서, Nav2의 모든 입력과 출력이 자기 로봇 것만 보도록 연결한다.

```mermaid
flowchart TB
    N1["Nav2 · /robot1"] --> C1["/robot1/cmd_vel"]
    S1["/robot1/scan"] --> N1
    N2["Nav2 · /robot2"] --> C2["/robot2/cmd_vel"]
    S2["/robot2/scan"] --> N2
```

| 설정 | 로봇 1 | 로봇 2 |
|---|---|---|
| 이름공간 | `/robot1` | `/robot2` |
| LiDAR 입력 | 로봇 1의 LiDAR | 로봇 2의 LiDAR |
| 속도 명령 출력 | 로봇 1 구동 그래프 | 로봇 2 구동 그래프 |
| 몸체 좌표 이름 | 로봇 1 전용 | 로봇 2 전용 |
| 목표 받는 창구 | 로봇 1 전용 액션 | 로봇 2 전용 액션 |
| 지도 | 같은 창고 지도를 함께 써도 된다 | 같은 창고 지도를 함께 써도 된다 |

### 공식 예제는 어떻게 하나

Isaac Sim 공식 다중 로봇 튜토리얼에서는 Nova Carter마다 carter1, carter2, carter3처럼 다른 이름공간을 주고, 각 로봇의 그래프와 launch 파일이 같은 이름공간을 쓴다. 실행하면 RViz2 창이 세 개 열리고, 각 창의 지도 토픽으로 어느 로봇의 창인지 확인한다. 지도는 세 로봇이 같은 지도 파일을 함께 쓸 수 있다.

### 이름공간이 안 붙는 함정

ROS 2에서 토픽 이름을 `/scan`처럼 슬래시(`/`)로 시작하게 쓰면 "절대 이름"이 되어, 프로그램에 이름공간을 붙여도 그대로 `/scan`에 머문다. `scan`처럼 슬래시 없이 쓰면 "상대 이름"이 되어 `/robot1/scan`으로 바뀐다. 두 로봇이 같은 명령에 반응한다면 설정 파일에 절대 이름으로 적힌 토픽이 없는지 먼저 확인한다.

### 한 대씩, 그다음 동시에

두 Nav2가 모두 실행되었다고 서로 간섭 없이 주행한다는 뜻은 아니다. 로봇 1에만 목표를 보내 로봇 2가 그대로 있는지 확인하고, 반대로도 확인한다. 그다음에 두 로봇에 동시에 목표를 준다.

## 6. 좁은 통로에서 두 로봇이 만나면

로봇마다 Nav2가 따로 돌기 때문에, 각 Nav2는 상대 로봇의 계획을 모른다. 상대 로봇은 LiDAR에 잡히는 "움직이는 장애물"일 뿐이다. 그래서 좁은 통로에서 마주치면 서로 비켜 주지 못하고 둘 다 멈추거나(교착, deadlock) 부딪힐 수 있다.

![동시에 보내면 마주 보고 멈출 수 있고, 한 대씩 보내면 모두 지나간다.](https://www.sssrobotics.com/images/articles/nav2-multi-robot-automated-validation/diagram-corridor.svg)

*동시에 보내면 마주 보고 멈출 수 있고, 한 대씩 보내면 모두 지나간다.*

| 상황 | 생길 수 있는 문제 | 처음 해 볼 대응 |
|---|---|---|
| 같은 통로를 동시에 지나감 | 마주 보고 멈춤 | 한 대씩 순서대로 보낸다. |
| 상대가 LiDAR 높이 밖에 있음 | 상대를 장애물로 못 봄 | 센서 높이·비용 지도 입력 확인 |
| 목표 지점이 서로 가까움 | 도착 후 서로 길을 막음 | 목표 사이 간격을 충분히 둔다. |

여러 로봇의 길을 함께 조율하는 일은 별도의 상위 계획(다중 로봇 경로 조율)이 필요한 연구 주제다. 이 단계에서는 시험 조건을 단순하게 두고, 어떤 조건에서 시험했는지 기록하는 것이 중요하다. 공식 튜토리얼도 로봇이 부딪히거나 위치를 잃으면 LiDAR 그래프의 Publish Full Scan 옵션을 켜 보라고 안내한다.

## 7. 시뮬레이터를 ROS 2로 제어한다: Simulation Interfaces

### 왜 시뮬레이터를 명령으로 다뤄야 하나

주행 시험을 100번 반복한다고 해 보자. 매번 사람이 Isaac Sim에서 정지 버튼을 누르고, 로봇을 시작 위치로 옮기고, 다시 재생을 누를 수는 없다. 시뮬레이터를 ROS 2 명령으로 "멈춰, 처음으로 되돌려, 다시 시작해"라고 할 수 있으면 시험 스크립트가 이 과정을 자동으로 반복할 수 있다.

### Isaac Sim의 ROS 2 Simulation Control

ROS 2 Simulation Interfaces는 여러 시뮬레이터를 같은 방식의 ROS 2 명령으로 제어하려고 만든 공통 규격이다. Isaac Sim은 이 규격을 isaacsim.ros2.sim_control이라는 확장 기능으로 제공하며, Isaac Sim 5.0 이상과 simulation_interfaces 패키지가 필요하다.

| 하고 싶은 일 | 쓰는 서비스 |
|---|---|
| 재생·일시정지·정지 | `/set_simulation_state` |
| 처음 상태로 되돌리기 | `/reset_simulation` |
| 몇 단계만 진행하기 | `/step_simulation` |
| 장면 속 물체 목록·위치 읽기 | `/get_entities`, `/get_entity_state` |
| 물체를 특정 위치에 놓기 | `/set_entity_state` |
| 물체 추가·삭제 | `/spawn_entity`, `/delete_entity` |

```bash
ros2 service list -t | grep -i simul
ros2 service call /reset_simulation simulation_interfaces/srv/ResetSimulation
ros2 service call /set_simulation_state simulation_interfaces/srv/SetSimulationState "{state: {state: 1}}"
```

마지막 명령은 공식 문서의 예시로, state 1이 재생이다. ⚠️ 단계 진행은 일시정지 상태에서만 된다. 공식 문서에 따르면 한 단계씩 진행하려면 시뮬레이션이 멈춰 있어야 하고, state 2가 일시정지다.

서비스 이름과 형식은 설치 버전에 따라 다를 수 있으므로, 명령을 복사하기 전에 `ros2 service list -t`로 실제로 제공되는 서비스를 확인한다.

## 8. 주행 시험을 자동으로 반복한다: SIL 배송 시험

### SIL 시험의 흐름

5일차에 본 SIL(Software-in-the-Loop)은 로봇 소프트웨어를 가상 로봇과 연결해 시험하는 방식이다. 이번에는 그 시험을 사람 손 없이 반복하는 자동 시험으로 만든다. "창고 A 지점에서 B 지점까지 물건 배송"을 예로 들면 시험 스크립트는 다음을 반복한다.

```mermaid
flowchart LR
    A["시뮬레이터 초기화"] --> B["로봇을 시작 위치에"]
    B --> C["Nav2에 목표 전송"]
    C --> D["도착 또는 시간 초과 대기"]
    D --> E["결과·최종 위치 기록"]
    E --> A
```

### 성공을 무엇으로 판단하나

자동 시험은 "성공"의 기준을 숫자로 미리 정해야 한다. 기준이 없으면 결과를 기록해도 비교할 수 없다.

| 기록할 것 | 왜 필요한가 |
|---|---|
| 지도와 장면 버전 | 어떤 환경에서 시험했는지 특정한다. |
| 로봇 이름공간과 시작 위치 | 로봇별 조건을 구분한다. |
| 목표 위치와 제한 시간 | 성공 조건을 정의한다. |
| Nav2 결과와 최종 위치 오차 | 성공·실패를 객관적으로 판단한다. |
| 로그와 녹화 데이터(rosbag) | 실패 원인을 다시 보고 재현한다. |

### 한 번 통과는 증명이 아니다

한 번 도착했다고 그 로봇이 언제나 안전하게 도착한다는 뜻은 아니다. 같은 조건 반복, 시작 위치 바꾸기, 목표 여러 곳, 장애물 추가, 두 로봇 동시 주행을 각각 시험해야 한다. 그리고 시뮬레이션 시험을 많이 통과해도 실물 로봇의 안전은 실물 시험으로 따로 확인해야 한다. 12일차에 본 현실과의 차이(reality gap)는 주행에서도 그대로 존재한다.

## 9. 문제가 생기면 층을 나눠 찾는다

Nav2 문제는 원인이 여러 층에 걸쳐 있다. 설정 값부터 바꾸지 말고 아래에서 위로 확인한다.

| 증상 | 먼저 볼 곳 |
|---|---|
| Nav2 프로그램이 안 보인다 | ROS 2 환경 설정, launch 로그 |
| 목표 받는 액션이 없다 | Nav2 실행 상태, 이름공간, 준비 상태(active) |
| 경로는 생기는데 로봇이 안 움직인다 | 제어기 출력, `cmd_vel` 이름공간, 13일차 구동 그래프 |
| 지도 위 로봇 위치가 튄다 | 지도→주행거리→몸체로 이어지는 좌표 변환, 시작 위치 |
| 장애물을 못 피한다 | LiDAR 토픽·좌표, 비용 지도 입력 |
| 두 로봇이 같은 명령에 반응한다 | 이름공간, 절대 이름으로 적힌 토픽 |
| 반복 시험이 불안정하다 | 초기화 순서, 시뮬레이터 응답, 시작 상태 |

경로가 이상하다고 바로 경로 계획기 설정을 바꾸면, 좌표나 토픽 연결 같은 근본 원인을 가릴 수 있다. 명령 경로와 좌표가 맞는지 먼저 확인한다.

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["13일차 LiDAR·구동 그래프 확인"] --> B["창고 점유 격자 지도 생성"]
    B --> C["한 대 Nav2 실행·짧은 목표"]
    C --> D["두 대 Nav2를 이름공간으로 실행"]
    D --> E["한 대씩 목표·독립 반응 확인"]
    E --> F["Simulation Control로 초기화·재생"]
    F --> G["자동 배송 시험 스크립트로 반복"]
```

### 필요 환경

- OS·GPU: Isaac Sim 공식 요구사항을 만족하는 Ubuntu PC와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1, ROS 2 Jazzy 기준이다.
- ROS 2 패키지: Nav2, RViz2, simulation_interfaces.
- 장면과 로봇: Isaac Sim의 공식 다중 로봇 내비게이션 예제(Nova Carter 여러 대)와 그 launch 패키지. 공식 튜토리얼에서는 Window > Examples > Robotics Examples의 ROS2 > Navigation > Multiple Robots에서 병원·사무실 장면을 연다.
- 공식 문서는 다중 로봇 내비게이션이 CPU를 많이 쓴다고 밝히므로, 처음에는 로봇 수를 줄여 시작한다.

| 순서 | 목적 | 핵심 명령·작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 13일차 연결 확인 | `ros2 topic hz /robot1/scan` | 로봇별 LiDAR·속도 토픽이 따로 있다. |
| 2 | 지도 준비 | Occupancy Map 확장으로 지도·YAML 저장 | RViz2에서 LiDAR 점이 지도 벽과 겹친다. |
| 3 | 한 대 주행 | Nav2 실행, RViz2의 목표 지정 | 경로가 통로로 잡히고 목표 근처에 도착한다. |
| 4 | 두 대 주행 | 이름공간별 Nav2 실행 | 각 로봇이 자기 목표만 받아 움직인다. |
| 5 | 시뮬레이터 제어 | `/reset_simulation`, `/set_simulation_state` | 명령만으로 초기화·재생이 된다. |
| 6 | 자동 시험 | 초기화→목표→결과 기록 반복 스크립트 | 시험마다 결과와 최종 위치 오차가 기록된다. |

⚠️ 지도 원점과 해상도가 틀리면 Nav2 설정을 아무리 바꿔도 해결되지 않는다. 2단계를 건너뛰지 않는다.

⚠️ Nav2를 실행하기 전에 시뮬레이션을 재생해 둔다. 공식 튜토리얼도 ROS를 실행하기 전에 Play를 누르라고 안내한다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 두 로봇의 Nav2 설정에서 절대 이름으로 적힌 토픽을 찾아 주는 점검 | `scan`, `cmd_vel`, 좌표 이름이 모두 포함되는지 | 이름공간을 따르지 않는 토픽 목록이 나온다. |
| 초기화→목표 전송→결과 기록을 반복하는 자동 배송 시험 스크립트 | 제한 시간, 성공 기준(최종 위치 오차)이 숫자로 정해졌는지 | 시험 회차별 성공 여부·소요 시간·오차가 CSV로 남는다. |
| 내 Isaac Sim 버전에서 Simulation Control 서비스 목록을 확인하는 명령 | 실제 서비스 이름과 형식이 내 환경과 같은지 | 사용 가능한 서비스 목록과 호출 예시가 나온다. |

막히면 AI에게 "지금 단계 + OS·Isaac Sim·ROS 2 버전 + `ros2 node list`·`ros2 action list` 결과 + 에러 메시지 전문"을 함께 주고 물어본다.

## 11. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 속도 명령 vs 목표 위치 | 속도 명령은 "지금 이 속도로", 목표 위치는 "저기로 가라"다. Nav2는 목표를 받아 속도 명령을 만든다. |
| 지도 vs 비용 지도 | 지도는 벽이 있는지만, 비용 지도는 로봇 크기와 새 장애물까지 반영한 "가기 어려운 정도"다. |
| 경로 계획기 vs 제어기 | 계획기는 전체 길을 그리고, 제어기는 그 길을 따라가는 매 순간 속도를 정한다. |
| 토픽 vs 액션 | 토픽은 계속 흘려보내는 방송, 액션은 목표를 보내고 진행·결과를 받는 긴 작업이다. |
| 절대 이름 vs 상대 이름 | `/scan`은 이름공간을 따르지 않고, `scan`은 `/robot1/scan`처럼 바뀐다. |
| Nav2 결과 성공 vs 실제 도착 | 결과 메시지와 실제 최종 위치 오차를 함께 봐야 한다. |
| SIL 시험 통과 vs 실물 안전 | 시뮬레이션 반복 시험은 개발을 돕지만, 실물 안전은 실물 시험으로 확인한다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Nav2 | 목표 위치를 받아 위치 추정·경로 계획·제어를 수행하는 ROS 2 자율주행 소프트웨어 묶음이다. |
| 점유 격자 지도(occupancy map) | 공간을 칸으로 나눠 막힘·빔·모름을 표시한 지도다. |
| 해상도·원점 | 지도 한 칸의 실제 크기와, 지도 그림이 실제 좌표와 맞는 기준점이다. |
| 위치 추정(localization) | 지도 위에서 로봇의 현재 위치와 방향을 추정하는 일이다. |
| 비용 지도(costmap) | 장애물과 로봇 크기를 반영해 주행 난이도를 점수로 나타낸 지도다. |
| 경로 계획기(planner) | 목표까지 지나갈 전체 경로를 계산한다. |
| 제어기(controller) | 경로를 따라가도록 매 순간 속도 명령을 만든다. |
| 목표 자세(goal pose) | 도착할 위치와 그때 바라볼 방향이다. |
| 액션(action) | 목표를 보내고 진행 상황과 결과를 받는 ROS 2 통신 방식이다. |
| 교착(deadlock) | 두 로봇이 서로 길을 막아 둘 다 움직이지 못하는 상태다. |
| Simulation Interfaces | 시뮬레이터를 ROS 2 서비스로 재생·정지·초기화·단계 진행하는 공통 규격이다. |
| SIL 자동 시험 | 시뮬레이터 초기화부터 결과 기록까지를 스크립트로 반복하는 소프트웨어 시험이다. |

### 스스로 점검하기

<details>
<summary>속도 명령을 직접 보내는 방식과 Nav2에 목표를 주는 방식은 무엇이 다른가?</summary>

직접 보내면 사람이 매 순간 속도를 정해야 한다. Nav2는 목표 위치만 받으면 위치를 추정하고 길을 계획해 속도 명령을 스스로 만든다.

</details>

<details>
<summary>점유 격자 지도에서 미지 칸과 비점유 칸은 어떻게 다른가?</summary>

비점유 칸은 비어 있다고 확인된 칸이고, 미지 칸은 아직 관측하지 못해 비었는지 막혔는지 모르는 칸이다.

</details>

<details>
<summary>지도의 해상도나 원점이 틀리면 어떤 일이 생기는가?</summary>

지도 위 벽과 실제 장면의 벽이 어긋나, 빈 통로를 막힌 곳으로 보거나 벽을 빈 곳으로 보게 된다. Nav2 설정을 바꿔도 해결되지 않는다.

</details>

<details>
<summary>목표를 받는 액션은 보이는데 로봇이 움직이지 않으면 어디를 볼까?</summary>

제어기가 속도 명령을 내보내는지, 그 명령이 자기 로봇의 `cmd_vel`로 가는지, 13일차의 구동 그래프가 그 토픽을 구독하는지를 차례로 본다.

</details>

<details>
<summary>두 로봇을 함께 주행시킬 때 이름공간 외에 확인할 것은?</summary>

LiDAR 입력과 몸체 좌표 이름이 로봇별로 나뉘었는지, 절대 이름으로 적힌 토픽이 없는지, 시작 위치가 각각 맞는지, 좁은 통로에서 마주칠 때의 시험 조건을 확인한다.

</details>

<details>
<summary>시뮬레이터를 ROS 2 명령으로 초기화·재생할 수 있으면 무엇이 좋은가?</summary>

시험 스크립트가 사람 손 없이 같은 시작 상태에서 주행 시험을 여러 번 반복하고 결과를 기록할 수 있다.

</details>

<details>
<summary>SIL 시험을 한 번 통과하면 실물 로봇도 안전한가?</summary>

아니다. 조건을 바꿔 여러 번 시험해야 하고, 시뮬레이션과 현실의 차이가 있으므로 실물 안전은 실물 시험으로 따로 확인해야 한다.

</details>

## 13. 다음 글

15일차에는 이동에서 조작으로 넘어간다. 카메라로 물체를 찾는 인식을 GPU로 빠르게 처리하고, 로봇팔이 물체를 집을 자세를 정한 뒤 충돌 없이 움직이는 경로를 계산해 집어 옮기는 Pick & Place를 다룬다.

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
<summary>파트 4. 자율주행과 로봇팔 (13~16편) · 지금 읽는 글</summary>

13. [Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에서 연결하기](https://www.sssrobotics.com/archive/isaac-sim-ros2-lidar-differential-drive/)
14. Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지 (이 글)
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

- [NVIDIA Isaac Sim 5.1 — Multiple Robot ROS2 Navigation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_multi_navigation.html)
- [NVIDIA Isaac Sim 5.1 — ROS 2 Navigation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_navigation.html)
- [NVIDIA Isaac Sim 5.1 — ROS2 Simulation Control](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_simulation_control.html)
- [Nav2 공식 문서](https://docs.nav2.org/)
- [ROS 2 Simulation Interfaces 저장소](https://github.com/ros-simulation/simulation_interfaces)
