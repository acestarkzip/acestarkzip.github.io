<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df78111bbb2c4aa999dca1b -->

# Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지

> - **날짜 :** 2026-12-10
> - **내용 :** 창고 지도를 바탕으로 두 Carter 로봇에 Nav2를 연결하고, ROS 2 Simulation Interfaces와 SIL 시험으로 주행 과정을 확인한다.

학습일: 2026-12-10

---

## 요약

- DAY 13에서 구성한 LiDAR·차동 구동·namespace 기반 위에 지도와 Nav2 경로 계획을 올린다.
- Occupancy Map은 주행 공간의 점유 여부를 격자로 나타내며, Nav2는 위치 추정과 경로 계획·제어를 조합한다.
- 두 로봇이 같은 창고에서 주행하려면 토픽·TF·액션 이름뿐 아니라 지도, 시작 위치, 비용지도 설정도 로봇별로 맞춰야 한다.
- ROS 2 Simulation Interfaces와 SIL 시험으로 시뮬레이터 제어와 목적지 도착을 반복 확인한다.
- 이 글은 제공된 실습을 재현하기 위한 안내다. 실제 환경의 안전 주행 인증이나 새로 실행한 성공 결과를 뜻하지 않는다.

**English summary:** This note extends the two-robot ROS 2 graph with an occupancy map and Nav2 navigation. It explains the DLI sequence for map preparation, multi-robot navigation, simulation control through ROS 2 Simulation Interfaces, and software-in-the-loop (SIL) delivery tests.

*NVIDIA DLI Getting Started with Isaac ROS Day 14의 `present_14-1`~`present_14-5`, `multi_carter_nav2.launch.py`, `sil_delivery_test.py` 자료를 기준으로 재구성했다.*

## 이 글을 읽는 순서

DAY 13은 센서 메시지를 보내고 Twist를 받아 차동 구동을 움직이는 그래프를 연결했다. 이번에는 로봇이 직접 속도를 지정하는 단계를 넘어, 지도 안의 목표 지점까지 Nav2가 주행 명령을 만들도록 한다. 지도를 만들거나 불러온 뒤 단일 로봇, 두 로봇, 시뮬레이터 제어, SIL 자동 검증 순서로 살핀다.

## 1. Nav2는 무엇을 해결하는가

`/cmd_vel`에 직접 속도를 발행하면 사용자가 전진·회전 명령을 계속 정해야 한다. Nav2(Navigation 2)는 목표 pose를 받아 경로를 계획하고, 장애물과 현재 위치에 따라 속도 명령을 계산한다. 센서·TF·지도·주행 제어가 서로 맞아야 목표로 갈 수 있다.

```mermaid
flowchart LR
    A[지도·목표 pose] --> B[Nav2 경로 계획]
    C[LiDAR·위치·TF] --> B
    B --> D[속도 명령]
    D --> E[차동 구동]
    E --> C
```

Nav2가 성공을 보장하는 마법 상자는 아니다. map frame과 odom/base frame 변환, 센서 좌표계, 로봇 footprint와 제한값이 어긋나면 계획·제어 결과가 달라진다.

## 2. Occupancy Map 읽기

Occupancy Map은 작업 공간을 셀 격자로 나누고 각 셀을 점유·비점유·미지 상태로 표현한다. 벽과 통로, 장애물 사이의 빈 공간을 지도에서 파악하면 경로 계획기가 지나갈 곳을 계산할 수 있다.

| 지도 상태 | 뜻 | 주행에서의 고려 |
|---|---|---|
| 점유 | 벽·장애물로 판단된 셀 | 일반적으로 지나갈 수 없음 |
| 비점유 | 주행 가능한 것으로 관측한 셀 | 로봇 footprint와 여유 폭 고려 |
| 미지 | 관측되지 않아 확정할 수 없는 셀 | 탐색 정책에 따라 주행 가능 여부 결정 |

DLI 실습의 첫 부분은 창고 지도 준비다. 지도 원점, 해상도, 크기, 좌표계와 실제 장면의 정합을 확인한다. 지도 픽셀만 확대해서 보는 것으로 위치 정합이 증명되지는 않는다. 로봇의 초기 pose와 눈에 보이는 벽·선반이 지도 위에 맞는지 확인한다.

## 3. Nav2의 구성 블록

Nav2는 여러 ROS 2 서버와 노드가 함께 동작한다. 정확한 구성이 DLI launch 파일과 Isaac Sim 버전에 따라 다를 수 있으므로 실제 launch와 parameter 파일에서 활성 노드를 확인한다.

| 기능 | 역할 |
|---|---|
| map server | 점유 격자 지도 제공 |
| localization | 로봇 pose를 map 기준으로 추정 |
| planner | 목표까지의 경로 생성 |
| controller | 경로를 따라갈 속도 명령 계산 |
| costmap | 장애물과 로봇 크기를 반영한 주행 비용 계산 |
| behavior/recovery | 계획 실패·막힘에 대응하는 행동 |
| lifecycle manager | 구성 요소의 시작·활성 상태 관리 |

단계별 진단 때에는 `ros2 node list`, `ros2 action list`, `ros2 topic list -t`로 현재 그래프를 확인한다. launch가 오류 없이 끝나도 lifecycle 상태가 active인지, goal action server가 있는지 확인한다.

## 4. 단일 Carter의 목표 주행을 먼저 확인한다

다중 로봇 실습 전에 한 대만 사용해 지도에서 시작 pose와 목표 pose를 지정한다. 센서 토픽과 TF가 DAY 13에서 정상인지 확인하고, Nav2가 생성한 경로가 통로를 지나 목표에 도달하는지 관찰한다.

```bash
ros2 node list
ros2 action list -t
ros2 topic echo --once /tf
```

목표는 위치와 방향을 모두 가진 pose다. 목표 좌표계를 확인하고, 목표가 벽이나 지도 밖에 있지 않은지 확인한다. 처음에는 짧고 명확한 통로 끝에 목표를 둔다. 맵 밖 또는 불가능한 목표를 주면 계획 실패 원인 구분이 어려워진다.

| 확인 시점 | 관찰할 내용 |
|---|---|
| 목표 제출 전 | map frame, 시작 pose, 목표 pose |
| 계획 생성 | 경로가 벽을 통과하지 않는지 |
| 주행 중 | LiDAR 반응, costmap, 속도 명령 |
| 종료 후 | 성공·취소·실패 상태, 실제 최종 pose |

## 5. 두 로봇 Nav2와 namespace

두 Carter에 각각 Nav2 인스턴스를 실행할 때에는 DAY 13 namespace 규칙을 이어 간다. `/robot1/...`과 `/robot2/...`처럼 토픽을 구분하고 각 인스턴스가 올바른 로봇의 센서, 구동기, TF를 바라보도록 연결한다.

주의할 점은 ROS 2의 절대 토픽 이름이다. 노드 namespace를 붙여도 절대 이름으로 고정한 토픽은 namespace를 따르지 않을 수 있다. `multi_carter_nav2.launch.py`와 parameter 파일에서 topic remap, frame ID, action 이름을 살펴본다.

| 설정 | robot1 | robot2 |
|---|---|---|
| namespace | `/robot1` | `/robot2` |
| base frame | 고유 prefix 포함 | 고유 prefix 포함 |
| scan 입력 | robot1 LiDAR | robot2 LiDAR |
| cmd_vel 출력 | robot1 구동 그래프 | robot2 구동 그래프 |
| Nav2 action | 로봇별로 접근 가능 | 로봇별로 접근 가능 |

한 대씩 goal을 보내고 다른 로봇의 pose가 바뀌지 않는지 먼저 확인한다. 이후 두 로봇의 동시 주행을 시도한다. 둘 다 Nav2를 실행했다는 것과 서로 간섭 없이 정확히 주행했다는 것은 서로 다른 검증 항목이다.

## 6. 좁은 통로와 두 로봇의 상호작용

서로 다른 Nav2 인스턴스는 상대 로봇을 자동으로 장애물로 인식하지 않을 수 있다. costmap의 센서 입력과 동적 장애물 표현에 따라 달라진다. 같은 통로를 두 로봇이 동시에 사용하면 경로가 겹치거나 교착할 수 있으므로 한 대씩 순차 주행하고, 통로 교차 상황은 따로 설계한다.

자동 주행 검증을 위해서는 시작 pose, 목표 pose, 장애물, 속도 제한과 timeout을 기록한다. ‘창고에서 움직였다’라는 한 가지 영상만으로 어떤 조건에서 주행이 성공했는지 재현하기 어렵다.

## 7. ROS 2 Simulation Interfaces

DLI 자료는 ROS 2 Simulation Interfaces를 사용해 ROS 2를 통해 시뮬레이터를 제어하는 방법을 다룬다. 시뮬레이션의 pause·reset·step 등 제어 기능을 이용하면 자동 시험에서 시작 상태를 준비하고 실행을 반복하기 쉬워진다.

인터페이스 가용 여부는 Isaac Sim 및 ROS 2 확장 구성에 따라 달라질 수 있다. 제공된 실습 launch와 노드에서 사용된 service/action 타입을 확인하고, 설치 환경에서 해당 인터페이스가 실제 제공되는지 `ros2 service list -t`와 `ros2 action list -t`로 확인한다. 이름을 추정해 명령을 복사하지 않는다.

## 8. SIL 자동 시험으로 목표 배송을 검증한다

SIL(Software-in-the-Loop)은 제어 소프트웨어를 시뮬레이션 환경에 연결해 시험하는 방식이다. 제공된 `sil_delivery_test.py`는 주행 시나리오를 소프트웨어로 반복 평가하는 실습 예제다. 시작 상태를 만들고 목표를 보내고 결과를 기록하는 자동화 흐름으로 읽는다.

| 시험 기록 | 재현에 필요한 이유 |
|---|---|
| 시나리오·지도 버전 | 시험 환경을 특정 |
| 로봇 namespace와 시작 pose | 로봇별 조건 확인 |
| goal pose와 제한 시간 | 요구 조건 정의 |
| 종료 코드·최종 pose | 성공/실패를 객관적으로 판단 |
| 로그·rosbag | 실패 원인 분석 및 재현 |

한 번 통과했다고 전체 주행 범위가 입증되는 것은 아니다. 동일 설정 반복, 시작 pose 변화, 목표 다양화, 센서·지도 오차 및 동시 로봇 주행을 따로 평가해야 한다. 문서에 기록된 실습 예제를 새 환경에서 돌리지 않았다면 PASS라고 기록하지 않는다.

## 9. 오류를 층별로 분리한다

| 증상 | 점검 순서 |
|---|---|
| Nav2 노드가 안 보임 | ROS 환경·launch·노드 종료 로그 |
| goal action이 없음 | Nav2 bringup·namespace·lifecycle |
| 로봇이 움직이지 않음 | controller output·cmd_vel remap·구동 graph |
| 지도 위 위치가 튐 | map→odom→base TF, 초기 pose |
| LiDAR가 장애물을 놓침 | scan topic·frame·costmap 입력 |
| 두 로봇이 같은 명령에 반응 | namespace와 absolute topic remap |
| 시뮬레이터 반복 실행이 불안정 | reset 순서, simulation interface 응답, 시작 상태 |

먼저 명령 경로와 frame이 맞는지 확인한 뒤 파라미터를 조정한다. 경로가 이상하다고 즉시 planner 값을 바꾸면 근본 원인을 가릴 수 있다.

## 10. 단계별 재현 순서

1. DLI 제공 Isaac Sim·ROS 2 환경과 Day 13 그래프를 실행한다.
2. 창고 occupancy map과 실제 장면의 정합을 확인한다.
3. 한 대에 짧은 Nav2 goal을 보내고 topic·TF·최종 pose를 기록한다.
4. 제공 multi-robot launch로 두 Carter에 각각 Nav2를 띄운다.
5. robot1/robot2에 별도 goal을 보내 독립 반응을 확인한다.
6. simulation interface로 초기화 및 반복 시험 흐름을 확인한다.
7. 제공 SIL 스크립트의 입력, 성공 조건, 출력 로그를 기록한다.

실습 자산의 실제 설치 위치·명령·패키지 이름은 DLI 압축 파일 내부 README와 해당 환경의 안내를 우선한다. 이 순서는 개념 재현 순서이며, 사용자의 환경에서 명령을 실행했다는 보고가 아니다.

## 11. 용어와 핵심 정리

| 용어 | 의미 |
|---|---|
| Occupancy Map | 공간 셀의 점유 여부를 나타내는 지도 |
| Nav2 | ROS 2 기반 이동 로봇 내비게이션 스택 |
| Costmap | 장애물과 로봇 크기를 고려해 주행 비용을 표현 |
| Goal Pose | 목적 위치와 방향 |
| Namespace | 로봇별 토픽·노드 경로 분리 |
| SIL | 제어 소프트웨어를 시뮬레이션에서 시험하는 방식 |
| Simulation Interface | ROS 2를 통한 시뮬레이터 제어 인터페이스 |

## 12. 스스로 점검하기

1. 점유 지도에서 미지 셀과 비점유 셀은 어떻게 다른가?
2. `/robot1/cmd_vel`과 `/robot2/cmd_vel`이 필요한 이유는 무엇인가?
3. Nav2 goal action이 보이지만 로봇이 움직이지 않으면 어느 연결을 점검할까?
4. 같은 창고에서 두 로봇을 주행시킬 때 namespace 외에 확인할 조건은 무엇인가?
5. 한 번의 SIL 성공이 실물 로봇의 안전을 증명하지 않는 이유는 무엇인가?

## 13. 다음 글

DAY 15에서는 GPU 가속 ROS 2 인식, Grasp Editor, RT-DETR 검출의 CPU/GPU 비교와 cuMotion을 이용한 Pick & Place를 다룬다.

[← 13일차: Isaac Sim·ROS 2·LiDAR·차동 구동](https://www.sssrobotics.com/archive/isaac-sim-ros2-lidar-differential-drive/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [15일차: GPU 가속 인식과 Pick & Place](https://www.sssrobotics.com/archive/gpu-perception-pick-place/)

## References

- NVIDIA DLI, *Getting Started with Isaac ROS*, Day 14 `present_14-1`~`present_14-5` (사용자 제공 ZIP)
- `multi_carter_nav2.launch.py`, `sil_delivery_test.py` (DLI 제공 실습 자료)
- ROS 2 Navigation2 공식 문서와 ROS 2 Simulation Interfaces 자료 (버전별 설치 환경에서 확인)
