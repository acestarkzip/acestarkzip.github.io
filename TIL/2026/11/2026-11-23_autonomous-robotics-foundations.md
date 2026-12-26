<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df781eba841daa3924611f1 -->

# 자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어

> - **날짜 :** 2026-11-23
> - **내용 :** 자율로봇이 주변을 인식하고 자신의 위치를 파악해 목적지까지 이동하는 원리를 설명한다. 차동구동, 오도메트리, PID 제어, A* 알고리즘부터 ROS 2, Isaac Sim과 Physical AI까지 연결한다.

학습일: 2026-11-23

---

## 요약

- 자율로봇은 주변을 측정하고 정보를 해석한 뒤, 자신의 위치를 추정하고 이동 경로를 결정한다.
- 차동구동과 오도메트리, PID 제어, A* 경로계획은 로봇의 움직임을 이해하기 위한 기본 기술이다.
- ROS 2는 로봇 구성 요소를 연결하고, Isaac Sim은 실제 로봇을 대신하는 가상 시험 환경을 제공한다.
- Physical AI와 파운데이션 모델이 발전해도 정확한 물리 모델, 제어, 안전 검증은 여전히 중요하다.

**English summary:** This note introduces the autonomous robotics pipeline, from sensing and perception to localization, planning, and feedback control. It explains differential-drive kinematics, odometry drift, PID control, and grid-based path planning, then connects these principles to ROS 2, NVIDIA Isaac Sim, Isaac ROS, and the broader Physical AI and Sim-to-Real workflow.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

로봇을 처음 배우는 독자라면 1~3절에서 전체 구조를 이해한 다음 4~6절에서 움직임의 원리를 익힌다. 7~9절은 이러한 기술이 실제 로봇 개발 환경과 AI에 어떻게 연결되는지 설명한다. 직접 실습하려면 10절의 로드맵을 순서대로 진행하고, 마지막에 용어 표와 질문으로 복습한다.

## 1. 자율로봇은 어떻게 스스로 움직이는가?

로봇에게 “창고에 있는 상자를 선반으로 옮겨라”라는 목표를 주었다고 가정하자. 사람이 바퀴의 회전 속도와 방향을 매번 지정한다면 원격 조종에 가깝다. 반면 로봇이 장애물을 발견하고, 자신의 위치를 파악하고, 이동할 길을 결정해 움직인다면 자율적으로 행동하는 것이다.

이처럼 주변 정보를 바탕으로 주어진 목표를 수행하는 로봇을 **자율로봇(Autonomous Robot)**이라고 한다. 자율성은 모든 상황을 완벽하게 처리한다는 뜻은 아니다. 특정 환경과 조건 안에서 사람의 개입 없이 수행할 수 있는 범위가 얼마나 넓은지가 중요하다.

| 로봇 종류 | 주요 역할 | 대표적인 기술적 과제 |
|---|---|---|
| 자율이동로봇(AMR) | 물류 운반, 청소, 순찰 | 위치추정과 장애물 회피 |
| 로봇팔(Manipulator) | 물체 집기, 조립, 배치 | 관절 운동, 물체 자세 추정 |
| 4족 보행 로봇 | 계단, 불규칙한 지면 이동 | 균형 유지와 발 디딤 |
| 휴머노이드(Humanoid) | 인간 중심 환경에서 이동과 작업 | 전신 제어, 균형, 양팔 협응 |
| 자율주행차 | 도로에서 이동 | 교통 상황 인지와 안전한 계획 |
| 드론·수중 로봇 | 3차원 공간 이동 및 관측 | 자세 안정화와 3차원 위치추정 |

자율로봇의 기본 원리는 형태가 달라도 같다. **정보를 얻고(Sense), 판단하고(Plan), 실행한다(Act).** 실행 결과를 다시 측정하여 다음 판단에 반영한다.

```mermaid
flowchart TD
    A["주변 환경과 로봇 상태"] --> B["센싱: 데이터 측정"]
    B --> C["인지: 데이터의 의미 해석"]
    B --> D["위치추정: 현재 자세 계산"]
    C --> D
    C --> E["계획: 이동 경로와 행동 결정"]
    D --> E
    E --> F["제어: 모터 명령 계산"]
    F --> G["행동: 로봇 움직임"]
    G --> A
```

실제 시스템은 단계가 반드시 일렬로 작동하지는 않는다. 여러 센서와 제어기가 서로 다른 주기로 병렬 동작한다. 예를 들어 모터 제어는 오차가 커지기 전에 빠르게 반응해야 하고, 전역 경로는 필요할 때 다시 계산할 수 있다.

### 몸을 가진 AI와 인간-로봇 상호작용

센서와 구동 장치를 통해 환경을 관측하고 환경에 영향을 주는 AI를 **체화된 AI(Embodied AI)**라고 부른다. 로봇은 컴퓨터 안에서 답을 출력하는 시스템과 달리 잘못된 움직임이 물체의 파손이나 사고로 이어질 수 있다.

사람과 같은 공간에서 동작하는 로봇은 인간-로봇 상호작용(Human-Robot Interaction, HRI)도 고려해야 한다. 사람의 명령을 이해하는 것뿐 아니라 움직임을 예측할 수 있도록 의도를 전달하고, 위험한 상황에서 감속하거나 정지하는 기능을 갖추는 것이 중요하다.

## 2. 로봇은 무엇으로 주변을 파악하는가?

사람이 눈으로 주변을 보고 몸의 움직임을 느끼는 것처럼 로봇은 센서를 이용해 정보를 수집한다. 그러나 센서 하나만으로는 모든 상황을 정확하게 파악할 수 없다.

| 센서 | 측정하는 정보 | 활용과 한계 |
|---|---|---|
| RGB 카메라 | 색상과 밝기 | 물체를 구분하지만 단일 영상만으로 정확한 거리를 구하기 어렵다. |
| 깊이·스테레오 카메라 | 물체까지의 거리 | 3D 공간을 파악한다. 표면 특성이나 조명 등의 영향을 받을 수 있다. |
| 라이다(LiDAR) | 레이저를 이용한 거리 | 벽과 장애물을 측정하여 지도와 위치추정에 활용한다. |
| 관성측정장치(IMU) | 각속도·가속도 | 자세 변화를 파악하지만 적분 오차가 누적될 수 있다. |
| 엔코더(Encoder) | 바퀴·관절의 회전량 | 이동거리와 관절 상태를 추정하지만 바닥 미끄러짐을 직접 측정하지 못한다. |
| 힘·토크·접촉 센서 | 힘, 회전력, 접촉 | 로봇팔의 파지나 보행 중 지면 접촉을 확인한다. |

여러 센서의 정보를 결합하는 것을 **센서 융합(Sensor Fusion)**이라고 한다. 바퀴 엔코더로 짧은 시간 동안 움직임을 추정하고 라이다로 주변 벽을 확인하면, 서로 다른 정보로 위치 오차를 보완할 수 있다.

### 센싱과 인지는 다르다

카메라가 사진을 촬영하는 것은 센싱이다. 사진 속 물체가 무엇인지 해석하는 것은 인지(Perception)다.

| 인지 기술 | 답하는 질문 |
|---|---|
| 물체 검출(Object Detection) | 화면의 어느 부분에 어떤 물체가 있는가? |
| 영상 분할(Segmentation) | 이미지의 각 픽셀은 바닥, 물체, 장애물 중 무엇에 해당하는가? |
| 깊이 추정·점군(Point Cloud) | 관측한 표면은 공간 어디에 있는가? |
| 자세 추정(Pose Estimation) | 물체의 위치와 방향은 무엇인가? |

로봇팔이 컵을 잡으려면 컵이라는 분류 결과만으로는 부족하다. 컵까지의 거리와 방향, 주변 장애물, 접근 가능한 자세도 필요하다. 이 때문에 영상 인식은 3차원 공간 정보와 연결되어야 한다.

## 3. 로봇은 자신의 위치를 어떻게 파악하는가?

목적지로 가려면 먼저 현재 어디에 있는지 알아야 한다. 로봇의 위치와 방향을 합친 값을 자세(Pose)라고 한다. 평면에서 움직이는 로봇의 자세는 보통 x, y, θ(회전 방향)로 표현한다.

- **오도메트리(Odometry):** 바퀴 회전이나 센서의 변화를 이용해 이동한 양을 추정한다.
- **위치추정(Localization):** 센서 관측과 지도 등을 이용해 현재 자세를 추정한다.
- **지도 작성(Mapping):** 주변 환경의 공간 구조를 기록한다.
- **동시적 위치추정 및 지도 작성(SLAM):** 지도가 없거나 충분하지 않을 때 위치와 지도를 함께 추정한다.

이미 창고 지도가 있다면 로봇은 라이다로 측정한 벽과 지도를 비교하여 현재 위치를 추정할 수 있다. 지도가 없다면 SLAM으로 환경을 탐색하며 지도를 구축할 수 있다.

기존 지도 안에서 위치를 추정하는 대표적인 방식 중 하나가 **AMCL(Adaptive Monte Carlo Localization)**이다. 여러 위치 후보를 두고 센서 관측과 일치하는 후보의 가능성을 높이는 방식이다. 지도와 센서 관측이 맞지 않거나 초기 위치가 크게 틀리면 정확한 위치추정이 어려워질 수 있다.

```mermaid
flowchart LR
    A["엔코더·IMU"] --> C["이동량으로 자세 예측"]
    B["라이다·카메라"] --> D["환경과 지도 비교"]
    C --> E["자세 추정"]
    D --> E
    M["기존 지도"] --> D
    E --> F["경로계획"]
```

## 4. 두 바퀴로 이동하는 로봇: 차동구동

차동구동(Differential Drive)은 왼쪽과 오른쪽 바퀴의 속도를 서로 다르게 조절해 방향을 바꾸는 구조이다. 로봇 청소기와 많은 이동로봇에서 사용한다.

![왼쪽과 오른쪽 바퀴의 속도 차이에 따라 직진, 회전하며 전진, 제자리 회전이 나온다.](https://www.sssrobotics.com/images/articles/autonomous-robotics-foundations/diagram-drive.svg)

*왼쪽과 오른쪽 바퀴의 속도 차이에 따라 직진, 회전하며 전진, 제자리 회전이 나온다.*

| 왼쪽 바퀴 | 오른쪽 바퀴 | 로봇의 이동 |
|---|---|---|
| 같은 속도로 전진 | 같은 속도로 전진 | 직진 |
| 느리게 전진 | 빠르게 전진 | 왼쪽으로 회전 |
| 뒤로 회전 | 같은 크기로 앞으로 회전 | 왼쪽 제자리 회전 |
| 같은 속도로 후진 | 같은 속도로 후진 | 후진 |

바퀴 반지름을 r, 두 구동 바퀴 사이 거리를 L, 오른쪽·왼쪽 바퀴 각속도를 ωR, ωL이라고 하면, 미끄러짐이 없는 이상적인 조건에서 다음 관계가 성립한다.

- 전진 속도 v = r(ωR + ωL) / 2
- 회전 각속도 ω = r(ωR − ωL) / L

바퀴의 속도로 로봇의 움직임을 구하는 것은 정기구학(Forward Kinematics)이고, 원하는 로봇의 전진·회전 속도에서 바퀴 속도를 구하는 것은 역기구학(Inverse Kinematics)이다.

- 오른쪽 바퀴 각속도: ωR = (v + ω × L/2) / r
- 왼쪽 바퀴 각속도: ωL = (v − ω × L/2) / r

위 식에서 ω × L/2는 회전 각속도 ω에 바퀴 간격의 절반을 곱한 값이다. 혼동을 피하려고 코드에서는 바퀴 간격을 `wheel_base`, 바퀴 각속도를 `omega_left`, `omega_right`처럼 구분하면 좋다.

### 실험 1. 오도메트리의 오차는 왜 누적되는가?

수업의 단순 기구학 모델은 바퀴 반지름 0.14m, 바퀴 간격 0.413m을 가정한다. 시뮬레이션에서 전진 속도 0.5m/s를 주면 양쪽 바퀴가 약 3.57rad/s로 회전한다. 회전 각속도도 0.5rad/s를 주면 왼쪽은 2.83rad/s, 오른쪽은 4.31rad/s가 된다.

오도메트리가 이상적인 바퀴 치수와 회전을 기준으로 위치를 누적할 때, 실제 이동에 미끄러짐 또는 마모가 있다면 추정 위치가 실제와 달라진다. 이러한 누적 오차를 드리프트(Drift)라고 부른다.

| 실험 조건 | 수치 모델 재실행 결과 |
|---|---|
| 무작위 미끄러짐 계수 3%, 오른쪽 바퀴 유효 회전량 1% 감소 가정 | 사각형 세 바퀴 주행 |
| 72초 후 위치 오차(난수 시드 5개) | 0.89~1.15m |

이는 실제 로봇의 마모를 측정한 결과가 아니다. 첨부 실습의 단순화된 모델과 동일한 설정을 별도 계산 환경에서 재실행한 결과이다. 바퀴만으로 위치를 추정하는 방식의 한계를 보여 주는 예이다.

## 5. 목적지를 정하는 것과 정확히 움직이는 것은 다르다: PID 제어

로봇이 90도 회전해야 한다고 결정하는 것과 실제로 정확히 90도에 멈추도록 만드는 것은 다르다. 모터는 명령에 즉각 반응하지 않을 수 있고, 마찰이나 하중의 영향도 받는다.

원하는 상태와 현재 상태의 차이를 계속 계산하고 명령을 조절하는 것을 **피드백 제어(Feedback Control)**라고 한다.

```mermaid
flowchart LR
    A["목표 방향"] --> B["오차 계산"]
    B --> C["PID 제어기"]
    C --> D["모터 및 로봇"]
    D --> E["현재 방향 측정"]
    E --> B
```

PID는 세 가지 방식으로 오차에 대응한다.

| 요소 | 판단 기준 | 역할과 주의점 |
|---|---|---|
| P(비례) | 지금 오차가 얼마나 큰가? | 오차에 비례해 반응한다. 너무 크면 목표를 지나치거나 진동할 수 있다. |
| I(적분) | 오차가 얼마나 오래 쌓였는가? | 지속적인 외란 때문에 남는 오차를 줄인다. 과한 적분은 큰 넘침을 유발할 수 있다. |
| D(미분) | 오차가 얼마나 빠르게 변하는가? | 목표 접근 중 급격한 변화나 넘침을 완화할 수 있다. 측정 잡음에 민감하다. |

세 항을 더해 제어 명령을 계산한다. 각각의 영향력을 정하는 값이 이득(Gain) Kp, Ki, Kd이다. 출력에 한계가 있는 실제 모터에서는 적분이 무한히 커지는 것을 방지하는 anti-windup도 필요하다.

### 실험 2. 90도 방향 전환 응답 비교

수업 모델의 모터 시정수는 0.25초, 명령 회전 속도 상한은 2rad/s이다. 아래 결과는 같은 수치 모델을 재실행한 값이며 정착시간은 목표의 ±2% 범위에 들어와 이후 유지되는 시간이다.

| 제어기 | 오버슈트 | 정착시간 |
|---|---:|---:|
| P, Kp=1 | 0.0% | 2.93초 |
| P, Kp=6 | 10.1% | 2.13초 |
| P, Kp=20 | 9.6% | 1.97초 |
| PD, Kp=20, Kd=1.5 | 2.9% | 1.29초 |

회전 속도에 일정한 손실을 추가한 별도 조건에서는 P 제어의 마지막 오차가 2.86도, PI 제어의 마지막 오차가 0.11도였다(6초 시점).

목표가 (3, 1)m인 점으로 이동하는 예제에서도 방향 이득이 작으면 목표 주변을 맴돌 수 있다. 자료의 수업 예시에서 Kp=0.5는 20초 안에 도달하지 못했고, Kp=1.5와 5는 각각 약 6.4초와 6.3초에 도달했다.

중요한 것은 특정 이득을 외우는 것이 아니라 **빠른 응답, 정확도, 안정성 사이의 관계**를 이해하는 것이다. 표의 수치는 동일 모델과 조건에서만 유효하며 다른 모터나 로봇에 그대로 적용할 수 없다.

![P만 세게 쓰면 목표를 지나치고, D를 더하면 덜 지나치고 빨리 멈춘다.](https://www.sssrobotics.com/images/articles/autonomous-robotics-foundations/diagram-pid.svg)

*P만 세게 쓰면 목표를 지나치고, D를 더하면 덜 지나치고 빨리 멈춘다.*

## 6. 로봇은 장애물을 피해 어떤 길을 선택하는가?

출발점과 목적지가 주어졌다고 해서 직선으로 이동할 수 있는 것은 아니다. 벽과 선반 같은 장애물을 피해 이동할 길을 찾아야 한다.

![창고 지도를 RViz2에 띄운 화면. 진한 보라색이 장애물, 그 둘레의 색 띠가 접근을 피할 영역이다.](https://www.sssrobotics.com/images/articles/autonomous-robotics-foundations/image-01-map.webp)

*창고 지도를 RViz2에 띄운 화면. 진한 보라색이 장애물, 그 둘레의 색 띠가 접근을 피할 영역이다.*

환경을 작은 칸으로 나누어 이동 가능한 곳, 장애물이 있는 곳, 아직 모르는 곳을 표현하는 지도를 점유격자 지도(Occupancy Grid)라고 한다. 로봇에는 실제 크기가 있으므로 장애물에 너무 가깝게 붙는 경로는 위험하다. 장애물 주위의 이동 비용을 높이거나 접근 금지 영역을 넓히는 것을 팽창(Inflation)이라고 한다.

### Dijkstra와 A*

| 알고리즘 | 경로 탐색 방식 |
|---|---|
| Dijkstra | 출발점에서 누적 이동 비용이 작은 위치부터 탐색한다. |
| A* | 누적 이동 비용과 목표까지 남은 비용의 추정값(휴리스틱)을 함께 고려한다. |

A*는 목표 방향을 고려하기 때문에 탐색 범위를 줄일 수 있다. 적절한 휴리스틱과 비용 조건을 만족하면 최단 비용 경로를 찾는다. 항상 더 빠르다거나 모든 환경에서 최적이라는 뜻은 아니다.

![작은 예시 지도에서 두 알고리즘이 목표를 찾을 때까지 확인한 칸. 경로 길이는 같다.](https://www.sssrobotics.com/images/articles/autonomous-robotics-foundations/diagram-astar.svg)

*작은 예시 지도에서 두 알고리즘이 목표를 찾을 때까지 확인한 칸. 경로 길이는 같다.*

### 실험 3. 동일 창고 지도에서의 비교

해상도 0.05m/칸, 크기 480×776칸(24.0×38.8m), 장애물 팽창 반경 0.35m인 지도에서 같은 출발·목표 위치로 비교한 수치 모델 재실행 결과이다.

| 알고리즘 | 경로 길이 | 방문 처리한 격자 수 |
|---|---:|---:|
| Dijkstra | 29.2m | 200,601 |
| A* | 29.2m | 69,947 |

A*는 이 조건에서 같은 길이의 경로를 찾으면서 방문 처리한 격자 수를 약 65.1% 줄였다. 이는 실제 실행 시간 감소율을 측정한 결과가 아니다. 또한 실습의 단순한 8방향 격자 탐색은 대각선 모서리 통과 등 실제 로봇의 모든 안전 조건을 보장하지 않는다.

### 경로계획과 내비게이션의 차이

- 전역 계획(Global Planning): 지도 전체를 바탕으로 목적지까지 갈 경로를 찾는다.
- 지역 계획·제어(Local Planning/Control): 주변 장애물과 현재 상태를 고려해 실제 속도 명령을 결정한다.
- 내비게이션(Navigation): 위치추정, 지도, 경로계획, 제어, 복구 행동 등을 통합하여 목표에 도달하는 과정이다.

로봇팔은 바퀴 이동과 다르게 여러 관절의 움직임과 충돌 여부를 고려해 궤적(Trajectory)을 계획한다. 이동로봇과 로봇팔의 목적은 달라도 계획과 제어를 분리한다는 원리는 같다.

## 7. 로봇의 여러 소프트웨어를 연결하는 ROS 2

로봇의 소프트웨어는 보통 센서 처리, 위치추정, 경로계획, 모터 제어 등으로 나뉜다. 이를 각각 개발하더라도 데이터를 주고받을 공통 규칙이 없다면 전체 로봇을 통합하기 어렵다.

**ROS 2(Robot Operating System 2)**는 이러한 분산 시스템을 만들 수 있도록 통신과 개발 도구를 제공하는 오픈소스 로봇 소프트웨어 프레임워크이다. 이름과 달리 Ubuntu처럼 컴퓨터 자체를 운영하는 OS는 아니다.

| 용어 | 역할 |
|---|---|
| Node(노드) | 카메라 처리, 경로계획 등 독립적인 기능 단위 |
| Topic(토픽) | 센서값·속도 명령처럼 지속적으로 주고받는 데이터 채널 |
| Message(메시지) | 채널에서 주고받는 정해진 데이터 형식 |
| Publisher / Subscriber | 데이터를 발행하는 쪽과 구독하는 쪽 |
| Service / Action | 요청·응답 및 진행 상태가 있는 작업 요청(예: 목적지 이동) |
| TF | 센서, 몸체, 지도 좌표계 사이의 변환 관계 |
| RViz | 지도, 센서값, 로봇 자세와 경로를 확인하는 시각화 도구 |

```mermaid
flowchart LR
    A["센서 노드"] -->|"영상·거리"| B["인지·위치추정 노드"]
    B -->|"자세·장애물"| C["내비게이션 노드"]
    C -->|"속도 명령"| D["구동 노드"]
    D -->|"이동 상태"| B
```

실제 로봇을 통합할 때는 센서와 컴퓨터, 액추에이터(모터 등), 전원, 통신망, 비상 정지 체계까지 연결해야 한다. 특히 센서마다 측정 시간이 다르거나 좌표계가 다르면 같은 물체를 서로 다른 위치로 해석할 수 있다. 시간 동기화, TF, 통신 지연은 인식 모델의 성능만큼 중요하다.

대표적인 패키지 생태계에는 이동로봇 내비게이션을 위한 Nav2와 로봇팔 동작 계획을 위한 MoveIt이 있다.

## 8. NVIDIA Isaac 생태계: 시뮬레이션에서 로봇 소프트웨어까지

| 기술 | 무엇을 하는가? |
|---|---|
| Isaac Sim | 물리, 로봇, 센서와 환경을 가상 공간에서 시뮬레이션한다. |
| Isaac Lab | 시뮬레이션 기반 로봇 학습 과제를 구성하고 정책을 학습시키는 프레임워크이다. |
| Isaac ROS | ROS 2에서 GPU 가속 인식·로봇 기능을 활용하는 패키지와 워크플로이다. |
| Isaac Perceptor | 이동로봇의 인식과 공간 이해를 위한 참조 워크플로이다. |
| Isaac Manipulator | 로봇팔의 인식과 조작을 위한 참조 워크플로이다. |

Isaac ROS는 ROS 2를 대체하는 새로운 미들웨어가 아니라 ROS 2 생태계의 가속 기능을 제공한다. 예시로 cuVSLAM은 시각 기반 위치·지도 추정, nvblox는 3D 공간 재구성, cuMotion은 로봇팔 동작 계획, FoundationPose는 물체 자세 추정과 추적을 지원한다.

### GPU로 처리했는데 왜 데이터 전달 방식도 중요할까?

카메라 영상을 GPU로 처리한 뒤 다음 노드가 다시 GPU로 처리하려면 노드 사이 데이터 이동도 효율적이어야 한다. 매번 GPU에서 CPU로 복사하고 다시 GPU로 올리면 병목이 생길 수 있다.

수업의 Isaac ROS 4.0 환경에서 다루는 **NITROS(NVIDIA Isaac Transport for ROS)**는 가속기에 적합한 메시지 전달을 위한 기술이다.

- Type adaptation: 노드가 처리하기 좋은 데이터 표현을 사용하도록 한다.
- Type negotiation: 연결된 노드가 지원하는 표현을 바탕으로 전달 형식을 협의한다.
- CUDA with NITROS, NITROS Bridge, PyNITROS: 수업 버전에서 사용자 정의 GPU 노드, 프로세스 간 전달, Python 기반 데이터 처리 등에 관련된 기능이다.

지원하는 연결에서는 불필요한 메모리 복사를 줄일 수 있지만, 모든 연결이 자동으로 무복사라는 뜻은 아니다. 일반 ROS 메시지 변환이 필요한 상황도 있다. 이후 릴리스에서 NITROS의 대체 구조가 도입되고 있으므로 새 개발은 해당 버전 문서를 확인한다.

### 세 가지 컴퓨팅 역할

학습용 컴퓨터는 모델을 학습하고, 시뮬레이션용 컴퓨터는 가상 환경에서 데이터를 생성하며 검증한다. 로봇에 탑재되는 엣지 컴퓨터(Jetson 등)는 센서 처리와 실행을 담당한다. NVIDIA의 Three Computer Solution은 이 세 역할을 연결하는 개발 흐름을 설명한다. 반드시 물리 컴퓨터 세 대를 구매해야 한다는 뜻은 아니다.

## 9. Physical AI와 Sim-to-Real

Physical AI는 물리 세계를 이해하고 물리적 행동에 활용되는 AI를 가리킨다. 로봇은 인터넷 글만으로 균형, 마찰, 물체 조작을 충분히 학습하기 어렵다. 실물 데이터 수집에는 시간과 비용이 들고, 실패 시 파손 위험도 있다.

시뮬레이션에서는 다양한 환경을 반복 재현하고 위험한 실패도 실제 로봇을 손상시키지 않고 관찰할 수 있다. 정답 라벨이 있는 합성 데이터(Synthetic Data) 생성에도 활용된다.

```mermaid
flowchart LR
    A["가상 로봇·환경 구축"] --> B["합성 데이터·학습 경험 수집"]
    B --> C["AI 모델·정책 학습"]
    C --> D["시뮬레이션 검증"]
    D --> E["실물 로봇 적용"]
    E -->|"측정 데이터와 실패 기록"| A
```

가상에서 성공한 정책을 실제 로봇에 적용하는 과정이 **Sim-to-Real**이다. 두 환경의 마찰, 질량, 센서 잡음, 통신 지연 등이 달라 생기는 성능 차이를 Reality Gap이라고 한다. 시뮬레이터가 실제 물리 세계를 완전히 복제하지는 못하므로 실물 검증이 필요하다.

### 규칙 기반 기술과 최신 AI는 어떻게 함께 쓰이는가?

| 접근 | 특징 | 예시 |
|---|---|---|
| 모델·규칙 기반 | 사람이 설계한 수식과 규칙으로 판단 | PID, A*, 기구학 |
| 과제별 학습 | 특정 과제의 데이터와 경험으로 모델 훈련 | 물체 검출, 보행 강화학습 |
| 파운데이션 모델 | 광범위한 데이터로 사전학습하여 여러 작업에 활용 | VLM, VLA, 월드 모델 |

대규모 기반 모델(Foundation Model)은 여러 작업에 재사용할 수 있는 표현과 능력을 학습한다. 로봇의 경우 여러 환경과 로봇 형태에 걸쳐 일반화하는 것이 연구 과제이다.

- LLM(Large Language Model): 자연어 지시를 해석하고 작업 단계를 구성하는 데 활용한다.
- VLM(Vision-Language Model): 영상과 언어를 함께 처리한다.
- RAG(Retrieval-Augmented Generation): 관련 지도·작업 지침·매뉴얼을 검색해 모델에 제공하는 방식이다. 자체가 로봇 제어기는 아니다.
- VLA(Vision-Language-Action): 영상과 언어 등의 정보를 바탕으로 로봇 행동을 출력한다. NVIDIA GR00T 계열은 휴머노이드 분야의 관련 연구·개발 예이다.
- Mobility Foundation Model: 이동로봇의 관측과 이동 행동을 연결하는 학습 기반 접근이다. 강의에서 소개한 X-Mobility, COMPASS는 관련 연구 사례이며 실습은 Nav2 기반이다.

예를 들어 “선반에서 빨간 상자를 가져와라”라는 지시는 높은 수준의 모델로 이해할 수 있다. 하지만 물체 위치 확인, 관절 궤적 계산, 모터 추종과 안전 정지 등은 각각 적합한 인지·계획·제어 기능이 담당할 수 있다. 학습 기반 방식과 고전 제어 방식은 함께 사용할 수 있다.

### NVIDIA Cosmos

Cosmos는 Physical AI 개발에 활용되는 월드 파운데이션 모델(World Foundation Model) 플랫폼이다. 수업에서는 다음 역할을 소개한다.

| 계열 | 개념 |
|---|---|
| Predict | 현재 관측과 조건을 바탕으로 이후 장면을 생성·예측한다. |
| Transfer | 가상 장면을 다양한 시각적 조건으로 변환하는 데 활용한다. |
| Reason | 물리적 상황에 대한 영상·언어 기반 추론을 지원한다. |

생성된 영상이나 추론 결과는 실제 물리적 안전성을 증명하는 것이 아니다. 데이터 부족, Reality Gap, 안전성, 실시간 연산과 전력 제약은 여전히 중요한 연구 문제이다.

### 휴머노이드 연구와의 연결

휴머노이드가 상자를 집으려면 양팔과 몸체의 위치를 파악하고, 작업 중 균형을 유지하며, 물체에 맞게 힘을 조절해야 한다. 이동로봇에서 배운 좌표계, 상태 추정, 피드백 제어, 센서 융합은 이 문제에서도 기본 요소이다.

향후 연구에서는 단순히 움직임의 성공 여부만 보는 것이 아니라 목표 자세 오차, 동작 성공률, 반복 시험의 변동성, 충돌 여부, 시뮬레이션과 실물의 응답 차이를 함께 기록할 수 있다. 이는 이후 Sim-to-Real 실습에서 검증할 지표의 예시이며, 본 글에서 측정한 휴머노이드 성과는 아니다.

## 10. 직접 따라가기: 실습 로드맵

```mermaid
flowchart TD
    A["환경·버전 확인"] --> B["Python 계산 환경"]
    B --> C["차동구동과 오도메트리"]
    C --> D["PID 응답 비교"]
    D --> E["Dijkstra와 A* 비교"]
    E --> F["Isaac Sim·ROS 2 설치 및 확인"]
    F --> G["공개 Nova Carter 장면 재생"]
    G --> H["ROS 2 토픽·TF 확인"]
    H --> I["Nav2 목표 주행 및 결과 기록"]
```

**기준 환경:** Ubuntu 24.04 LTS, Isaac Sim 5.1.0, ROS 2 Jazzy, Python 3 가상환경, Nav2. NVIDIA 공식 5.1 요구사항에는 RTX 4080급 GPU, VRAM 16GB, RAM 32GB, Linux 드라이버 580.65.06이 최소 사양으로 제시된다. 과정 전체 작업 공간을 고려하면 SSD 여유 200GB를 확보하는 것이 좋다. Isaac Lab 2.3.2와 Isaac ROS 4.0은 이후 단계에 사용한다.

Isaac Sim 5.1은 수업 재현용 버전이며 현재 공식 문서에서는 지원 종료 릴리스로 표시된다. 신규 환경에는 지원되는 버전의 호환성 표를 확인한다. CPU 기반의 세 가지 수치 실험은 RTX GPU 없이도 수행할 수 있다.

| 단계 | 핵심 실습 작업 | ✅ 성공 기준 |
|---|---|---|
| 1. 환경 확인 | GPU 드라이버·RAM·디스크 확인(`nvidia-smi`, `free -h`, `df -h`) | 사용 가능한 GPU 및 여유 공간 확인 |
| 2. Python 환경 | 별도 작업 폴더에서 `python3 -m venv .venv`; 활성화 후 NumPy, Matplotlib, Pillow 설치 | 모듈 import 성공 |
| 3. 차동구동 | 직진, 제자리 회전, 원·사각형 이동을 계산하고 이상·오차 조건 비교 | 바퀴 속도와 경로 그래프 확인, 미끄러짐·마모에 따른 오차 확인 |
| 4. PID | 90도 방향 전환과 목표점 이동 모델 구성. P·PD·PI 조건 비교 | 오버슈트, 정착시간, 마지막 오차 계산 |
| 5. 경로계획 | 공개 ROS 예제 지도 또는 직접 만든 격자에서 Dijkstra와 A* 비교. 장애물 팽창 적용 | 같은 조건에서 경로 길이·탐색 칸 수 비교, 장애물 회피 확인 |
| 6. 설치 | 공식 설치 문서로 Isaac Sim 5.1과 ROS 2 Jazzy·Nav2 설치. `./isaac-sim.compatibility_check.sh` 실행 | 호환성 검사 및 Isaac Sim 실행 확인 |
| 7. ROS 통신 | 각각 ROS 환경을 불러온 두 터미널에서 talker와 listener 예제 실행 | listener가 발행 메시지를 수신 |
| 8. 예제 워크스페이스 | 공개 IsaacSim-ros_workspaces에서 버전에 맞는 브랜치를 선택해 Jazzy의 carter_navigation 및 필요한 의존 패키지 빌드 | colcon 빌드 성공, 설치된 패키지 확인 |
| 9. 장면 실행 | ROS 2 환경을 불러온 뒤 Isaac Sim 실행. ROS 2 Bridge 활성화, 공식 Nova Carter Navigation 예제 열고 Play | 창고와 로봇이 표시되고 시뮬레이션 시작 |
| 10. 연결 확인 | `ros2 topic list`, `ros2 topic hz /clock` 실행 | 시계·센서·TF·속도 명령 채널 확인 |
| 11. 자율주행 | ROS·예제 워크스페이스 환경을 불러온 터미널에서 `ros2 launch carter_navigation carter_navigation.launch.py` 실행. RViz에서 위치추정 확인 후 빈 공간에 목표 지정 | Navigation·Localization 활성, 목표 도달 확인 |
| 12. 기록 | 실행 조건·경로 길이·주행 시간·복구 횟수 기록 | 시연 수치와 본인 측정 결과를 분리한 시험 기록 작성 |

**실습 작성 기준:** 단순 계산 코드부터 단계별로 작성하고, 가정과 단위, 입력값, 출력값을 명시한다. 강의 파일이나 강의 코드가 필요하지 않도록 공개 문서와 직접 생성한 예제를 사용한다.

⚠️ 일반 Python 가상환경과 Isaac Sim 내장 Python, 시스템 ROS 2 환경을 섞지 않는다. ROS 통신을 확인할 때는 시뮬레이터를 재생하고 모든 관련 터미널에서 동일한 ROS_DOMAIN_ID를 사용한다. 공유 네트워크에서는 다른 로봇과 통신이 섞이지 않도록 별도 도메인 설정을 고려한다. 실제 로봇 연결 없이 가상 예제로 확인한다.

오류 발생 시 현재 단계, OS/GPU/버전, 입력 명령과 에러 메시지 전문을 기록하고 원인을 확인한다. 개발자 API 키 발급은 첫날 핵심 실습에 필요하지 않으므로 제외한다.

### 결과는 어디까지 확인되었는가?

수업의 Nova Carter 강사 시연에는 다음 기록이 있다.

| 항목 | 강사 시연 자료 |
|---|---:|
| /clock 발행 측정 | 약 39Hz |
| 계획 경로 길이 | 13.1m |
| 목표 도달 시간 | 22초 |
| 복구 동작 | 0회 |

이는 수업 자료에 기재된 시연 결과이며 본인의 실물 시험 결과가 아니다. Python 수치 실습 3종은 별도 CPU 환경에서 재실행하여 수치를 확인했다. Isaac Sim과 ROS 2를 실제로 구동하는 단계는 해당 환경에서 재검증해야 하며, 발행 주기와 주행 결과는 하드웨어와 장면에 따라 달라질 수 있다.

## 11. 헷갈리기 쉬운 개념

| 혼동하기 쉬운 개념 | 핵심 차이 |
|---|---|
| 센싱 vs 인지 | 측정하는 것과 측정값을 해석하는 것 |
| 오도메트리 vs 위치추정 | 이동량으로 자세를 누적 추정하는 것과 다양한 관측을 이용해 현재 자세를 추정하는 것 |
| 위치추정 vs SLAM | 기존 지도에서 위치를 추정하는 것과 지도·위치를 함께 추정하는 것 |
| 계획 vs 제어 | 어떤 경로·자세로 갈지를 정하는 것과 실제 움직임을 추종시키는 것 |
| ROS 2 vs Isaac ROS | 로봇용 공통 개발·통신 기반과 NVIDIA의 ROS 2 가속 기능 |
| Isaac Sim vs Isaac Lab | 가상 물리 환경을 구성하는 도구와 그 환경에서 로봇을 학습시키는 프레임워크 |
| Physical AI vs Embodied AI | 물리 세계를 이해하고 활용하는 AI의 넓은 개념과 몸·환경의 상호작용을 강조하는 AI 개념 |
| 시뮬레이션 성공 vs 실물 성공 | 가상 조건에서의 성공은 실물에서의 안전·성능을 자동 보장하지 않는다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Autonomous Robot | 주어진 목표와 조건 안에서 환경을 관측하고 스스로 행동하는 로봇 |
| HRI | 사람과 로봇 사이의 명령, 의도 전달, 협력과 안전에 관한 상호작용 |
| Sensor Fusion | 서로 다른 센서 정보를 결합해 정보를 보완하는 기술 |
| Pose | 물체나 로봇의 위치와 방향 |
| Localization / Mapping | 현재 위치 추정 / 주변 환경 지도 작성 |
| SLAM | 지도와 로봇의 위치를 함께 추정하는 기술 |
| AMCL | 기존 지도에서 여러 위치 후보의 가능성을 고려하는 위치추정 방식 |
| Differential Drive | 좌우 바퀴 속도 차이로 방향을 바꾸는 구동 구조 |
| Kinematics | 로봇의 움직임과 관절·바퀴 움직임 사이의 관계 |
| Odometry / Drift | 이동량에 기반한 위치 추정 / 누적되는 추정 오차 |
| PID | 현재·누적·변화 오차를 활용하는 피드백 제어 방식 |
| Overshoot / Settling Time | 목표 초과량 / 허용 오차 범위 안에서 유지되기까지의 시간 |
| Occupancy Grid / Inflation | 점유 상태를 칸으로 표현한 지도 / 장애물 주변 비용·금지 영역의 확대 |
| Dijkstra / A* | 누적 비용 기반 탐색 / 목표 비용 추정도 포함하는 탐색 |
| ROS 2 / Nav2 / RViz | 로봇 개발 기반 / 내비게이션 스택 / 시각화 도구 |
| TF | 서로 다른 로봇 좌표계의 변환 정보 |
| NITROS | 수업 버전에서 가속기용 메시지 이동의 불필요한 복사를 줄이는 기술 |
| Foundation Model | 다양한 과제에 활용할 수 있도록 사전학습한 모델 |
| LLM / VLM / VLA | 언어 모델 / 영상·언어 모델 / 영상·언어·행동 모델 |
| RAG | 관련 자료를 검색해 생성 모델에 추가 문맥을 제공하는 방식 |
| Cosmos | 월드 모델을 활용한 Physical AI 개발 플랫폼 |
| Sim-to-Real / Reality Gap | 가상에서 실제로 기술을 이전하는 과정 / 두 환경 사이의 차이 |

### 스스로 점검하기

<details>
<summary>1. 로봇 청소기는 어떤 종류의 자율로봇이며 어떤 센서를 활용할 수 있는가?</summary>

자율이동로봇의 예이다. 거리 센서, 카메라, 엔코더, IMU 등을 활용해 장애물과 자신의 이동 상태를 추정할 수 있다. 제품마다 센서 구성은 다르다.

</details>

<details>
<summary>2. 로봇에서 AI의 잘못된 판단이 특히 중요한 이유는 무엇인가?</summary>

판단이 물리적 행동으로 이어져 충돌·파손이나 사람의 부상으로 연결될 수 있기 때문이다. 시뮬레이션 검증과 실제 안전 체계가 필요하다.

</details>

<details>
<summary>3. 센싱, 경로계획, 모터 제어 중 항상 같은 주기로 실행해야 하는가?</summary>

아니다. 필요한 반응 속도에 따라 달라진다. 일반적으로 저수준 모터 제어는 목표와 상태의 차이에 빠르게 대응해야 하므로 전역 경로계획보다 짧은 주기가 요구되는 경우가 많다.

</details>

<details>
<summary>4. 오른쪽 바퀴가 왼쪽보다 빠르게 전진하면 어떤 일이 발생하는가?</summary>

일반적인 차동구동 좌표계에서 로봇은 왼쪽으로 회전한다. 두 바퀴 속도의 평균은 전진 속도, 차이는 회전 속도를 결정한다.

</details>

<details>
<summary>5. 바퀴 엔코더만으로 장시간 정확한 위치를 추정하기 어려운 이유는 무엇인가?</summary>

바퀴 미끄러짐, 모델 치수 오차, 센서 오차가 이동 거리 추정에 누적되기 때문이다. 지도와 센서 관측을 이용한 보정이 필요하다.

</details>

<details>
<summary>6. PID에서 P 이득만 계속 키우면 무조건 성능이 좋아지는가?</summary>

아니다. 목표에 빨리 접근할 수 있지만 오버슈트와 진동이 커질 수 있다. I·D 이득, 모터 특성, 출력 한계와 잡음을 함께 고려한다.

</details>

<details>
<summary>7. A*와 Dijkstra의 차이는 무엇이며 장애물을 팽창시키는 이유는 무엇인가?</summary>

A*는 목표까지의 예상 비용도 이용한다. 장애물을 팽창시키는 이유는 로봇이 크기가 있는 물체이므로 중심점만 장애물과 겹치지 않는 경로로는 충분하지 않기 때문이다.

</details>

<details>
<summary>8. Isaac ROS가 ROS 2를 대신하는가? NITROS의 목적은 무엇인가?</summary>

Isaac ROS는 ROS 2 기반의 가속 패키지이다. 수업에서 다룬 NITROS는 호환되는 노드 사이의 가속기 데이터 이동 비용을 줄이는 데 사용된다.

</details>

<details>
<summary>9. Cosmos Transfer는 어떤 문제에 활용할 수 있는가?</summary>

가상 환경의 시각적 다양성이 부족할 때 다양한 조명·외형 조건을 반영한 데이터를 생성하는 데 활용할 수 있다. 실물 성능의 자동 보장을 의미하지 않는다.

</details>

<details>
<summary>10. 언어 모델과 PID 제어기가 함께 사용될 수 있는 이유는?</summary>

언어 모델은 작업 의도를 이해하고 목표를 구조화할 수 있는 반면, PID는 측정된 오차를 이용해 모터의 움직임을 조절한다. 서로 다른 계층의 문제를 해결한다.

</details>

## 13. 다음 글

다음 글은 Isaac Sim에서 기본 도형으로 차동구동 이동로봇을 만드는 과정이다. 몸체와 바퀴, 충돌체, 관절, 물리 속성을 연결하고 키보드 조종과 센서 출력을 확인한다. 이번 글에서 설명한 바퀴 반지름과 바퀴 간격이 차동구동 제어기의 설정값으로 다시 등장한다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편) · 지금 읽는 글</summary>

1. 자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어 (이 글)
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

- NVIDIA DLI Robotics Foundations, Day 01: A Beginner's Guide to Autonomous Robots 및 Intro to Isaac ROS (학습 자료, 개념·실습 결과 참고)
- [NVIDIA Isaac Sim 5.1 — 설치 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/installation/index.html)
- [NVIDIA Isaac Sim 5.1 — 시스템 요구사항](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/installation/requirements.html)
- [NVIDIA Isaac Sim 5.1 — ROS 2 설치](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/installation/install_ros.html)
- [NVIDIA Isaac Sim 5.1 — ROS 2 Navigation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_navigation.html)
- [IsaacSim-ros_workspaces](https://github.com/isaac-sim/IsaacSim-ros_workspaces)
- [ROS 2 Jazzy 설치 문서](https://docs.ros.org/en/jazzy/Installation/Ubuntu-Install-Debs.html)
- [NVIDIA DLI — NITROS](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-ros/latest/an-introduction-to-ai-based-robot-development-with-isaac-ros/05-what-is-nitros.html)
- [NVIDIA Isaac ROS NITROS 저장소 및 버전 변경 안내](https://github.com/NVIDIA-ISAAC-ROS/isaac_ros_nitros)
- [NVIDIA Cosmos](https://www.nvidia.com/en-us/ai/cosmos/)
