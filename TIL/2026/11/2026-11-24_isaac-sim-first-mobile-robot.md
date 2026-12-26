<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df781cbb83bd0211a0cea0c -->

# Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2

> - **날짜 :** 2026-11-24
> - **내용 :** Isaac Sim에서 기본 도형으로 4륜 이동로봇을 만들고 물리, 관절, 차동구동을 구성한다. RGB 카메라와 2D LiDAR를 장착하고 ROS 2 및 RViz2에서 센서 데이터를 확인하는 원리를 설명한다.

학습일: 2026-11-24

---

## 요약

- 단순한 3D 모양에 물리 속성과 관절을 추가하면 가상 환경에서 움직이는 로봇을 구성할 수 있다.
- 차동구동 제어기는 원하는 이동 속도를 좌우 바퀴의 회전 속도로 변환한다.
- RGB 카메라와 2D LiDAR를 추가하여 로봇의 시점과 주변 장애물 정보를 관찰한다.
- ROS 2 Bridge와 OmniGraph를 통해 센서 데이터를 발행하고 RViz2에서 확인한다.

**English summary:** This note explains how to assemble a simple wheeled robot in NVIDIA Isaac Sim, including rigid bodies, colliders, revolute joints, articulation, differential-drive control, RGB cameras, and PhysX lidar. It connects simulated sensor data to ROS 2 and RViz2 while distinguishing ideal kinematics from physical simulation results.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

첫날에는 로봇이 정보를 얻고 판단하며 움직이는 전체 흐름을 이해했다. 이번에는 그중 움직임과 센싱을 가상 로봇으로 구현한다. 먼저 1~3절의 물리와 로봇 구조를 이해한 뒤, 4~6절에서 제어와 센서를 연결한다. 7~8절에서 실습을 재현하고 오류와 측정값을 확인한다.

## 1. 로봇을 왜 시뮬레이터에서 먼저 만드는가?

실제 로봇을 제작하려면 부품을 준비하고 조립하며 모터와 센서를 연결해야 한다. 잘못된 설계나 제어로 충돌하면 부품이 손상될 수도 있다.

Isaac Sim은 가상 공간에서 로봇의 모양, 무게, 충돌, 관절 운동, 센서와 환경을 구성하여 이러한 문제를 미리 시험할 수 있는 로봇 시뮬레이션 도구이다. 3D 모델을 보여 주는 것과 실제 물리 동작을 계산하는 것은 서로 다른 기능이다.

이번에 만드는 로봇은 직육면체 몸체, 네 개의 바퀴, 뒤쪽 두 구동 바퀴의 모터 역할을 하는 드라이브, 카메라와 라이다가 포함된 단순 이동로봇이다. 별도의 로봇 설계 파일을 불러오기 전에 기본 구성 요소를 직접 만들어 각 기능을 이해하는 것이 목적이다.

```mermaid
flowchart TD
    A["가상 공간에 3D 모양 만들기"] --> B["물리 속성으로 움직이는 부품 구성"]
    B --> C["관절로 몸체와 바퀴 연결"]
    C --> D["드라이브와 차동구동 제어"]
    D --> E["카메라와 LiDAR 장착"]
    E --> F["ROS 2로 데이터 전달"]
    F --> G["RViz2에서 센서 검증"]
```

### Isaac Sim 화면에서 알아야 할 것

| 화면 영역 | 역할 |
|---|---|
| Viewport | 로봇과 주변 환경을 3D로 관찰하는 화면 |
| Stage | 장면에 있는 물체와 계층 구조를 관리하는 영역 |
| Property | 선택한 물체의 위치, 회전, 물리 속성 등을 조정하는 영역 |
| Content | 로봇과 환경에 사용할 에셋을 탐색하는 영역 |
| Play / Stop | 물리 시뮬레이션 시작 및 정지 |
| Action Graph | 노드와 연결선을 이용해 제어 및 데이터 전달 로직을 구성하는 영역 |

수업 환경의 기본 장면은 미터 단위와 Z-up을 사용한다. X는 이번 로봇의 전후 방향, Y는 좌우 방향, Z는 위아래 방향으로 설정한다. 일반적으로 모든 USD 장면이 같은 단위를 쓰는 것은 아니므로 다른 에셋을 사용할 때는 Stage의 단위와 위쪽 축을 확인해야 한다.

실습에서 Play로 움직임을 시험하고 Stop으로 초기 상태에 돌아와 설정을 바꾼다. 구조나 물리 속성을 수정할 때는 시뮬레이션을 정지해 두는 것이 좋다.

## 2. 화면에 물체가 있어도 물리적으로 움직이지 않을 수 있다

Isaac Sim에 큐브를 추가하면 화면에서 볼 수 있다. 그러나 중력을 설정하지 않았거나 큐브를 물리적으로 움직이는 물체로 지정하지 않았다면 Play를 눌러도 움직이지 않을 수 있다.

| 구성 요소 | 의미 | 없을 때 나타나는 문제 |
|---|---|---|
| Mesh | 화면에 나타나는 3D 형태 | 시각적 형태가 없거나 관찰하기 어렵다. |
| Physics Scene | 중력과 물리 계산 환경을 구성 | 물리 계산 조건이 명시되지 않는다. |
| Rigid Body | 질량, 힘, 운동 등을 계산하는 강체 | 부품이 동적 강체로 움직이지 않는다. |
| Collider | 다른 물체와 접촉하는 경계 | 바닥이나 장애물을 통과할 수 있다. |
| Ground Plane | 바닥 충돌면을 제공 | 낙하하는 물체를 지지할 바닥이 없다. |

Mesh는 보이는 모양이며 Collider는 충돌 검사에 사용되는 형상이다. 두 형상이 항상 동일할 필요는 없다. 복잡한 외관에 단순한 충돌 형상을 사용하면 물리 계산을 줄일 수 있다.

### 큐브 낙하로 이해하는 물리

```mermaid
flowchart TD
    A["큐브 모양만 생성"] --> B["Physics Scene 추가"]
    B --> C["Rigid Body와 Collider 추가"]
    C --> D["중력에 의해 큐브가 낙하"]
    D --> E["Ground Plane과 충돌"]
    E --> F["큐브가 바닥 위에 정지"]
```

바닥이 없으면 중력으로 움직이는 큐브는 계속 떨어진다. 바닥과 큐브의 충돌 형상을 지정하면 접촉을 계산하여 바닥 위에 멈출 수 있다.

![Isaac Sim에서 큐브를 공중에 놓은 장면. 바닥의 그림자로 떠 있는 것을 알 수 있다.](https://www.sssrobotics.com/images/articles/isaac-sim-first-mobile-robot/image-01-cubes.webp)

*Isaac Sim에서 큐브를 공중에 놓은 장면. 바닥의 그림자로 떠 있는 것을 알 수 있다.*

정지 상태에서 중력가속도 9.81m/s²로 1초 동안 자유낙하할 때 이상적인 낙하 거리는 약 4.905m이다. 실제로 표시되는 좌표는 초기 위치, 재생 시간 및 물리 스텝에 따라 달라진다.

수업 시연에서는 일시적으로 바닥 없이 큐브를 떨어뜨린 뒤 바닥을 추가해 멈추는 차이를 확인했다. 이 실험으로 로봇의 바퀴가 지면을 통과하지 않고 지면의 힘을 받아 움직이려면 어떤 설정이 필요한지 이해할 수 있다.

![모양만 있으면 떨어지지 않고, 충돌 형상이 없으면 바닥을 통과한다.](https://www.sssrobotics.com/images/articles/isaac-sim-first-mobile-robot/diagram-drop.svg)

*모양만 있으면 떨어지지 않고, 충돌 형상이 없으면 바닥을 통과한다.*

## 3. 로봇의 구조: 몸체, 바퀴, 관절

### 3.1 OpenUSD 계층으로 부품을 정리한다

Isaac Sim은 OpenUSD로 장면을 표현한다. 장면 전체를 Stage라고 하고 장면 안의 정의 단위를 Prim이라고 한다. 여러 부품을 하나로 관리할 때는 위치, 회전, 크기 변환을 담는 Xform을 이용할 수 있다.

```mermaid
flowchart TD
    A["World: 전체 장면"] --> B["SimpleRobot: 로봇 전체 Xform"]
    B --> C["몸체: Cube"]
    B --> D["앞바퀴 2개와 뒷바퀴 2개"]
    B --> E["관절과 센서 장착부"]
    A --> F["물리 장면·바닥·장애물"]
    A --> G["제어 및 ROS 2 그래프"]
```

부모 Xform을 이동하면 그 아래의 부품도 함께 이동한다. 자식의 로컬 좌표는 부모 기준이며, 월드 좌표는 전체 장면 기준이다. 부모의 크기 조정도 자식에 영향을 준다. 예를 들어 크기가 0.1배인 부모 아래에서 자식 위치를 0.5m만큼 지정하면 단순한 축 정렬 조건에서는 전체 공간상 이동량이 0.05m가 된다.

다만 부모·자식으로 묶었다고 반드시 강체끼리 물리적으로 연결되는 것은 아니다. 몸체와 바퀴에 물리를 부여하면 서로 독립적인 강체가 되므로, 회전 관절을 만들어 연결해야 한다.

### 3.2 수업 로봇의 주요 치수

| 요소 | 수업 모델 설정 |
|---|---|
| 몸체 | 길이 2m, 폭 1m, 높이 0.5m |
| 바퀴 | 지름 0.75m, 반지름 0.375m, 폭 0.25m |
| 앞뒤 바퀴 중심 위치 | X = ±0.5m |
| 좌우 바퀴 중심 위치 | Y = ±0.75m |
| 좌우 바퀴 중심 간격 | 1.5m |
| 로봇 초기 높이 | Z = 0.4m |
| 구동 방식 | 뒤쪽 두 바퀴에 속도 드라이브 부여 |

이는 수업 재현을 위한 예제 치수이며 실제 제품의 사양이 아니다. 바퀴의 위치와 반지름은 차동구동 제어기에 입력하므로 정확히 기록해야 한다.

### 3.3 바퀴를 관절로 연결하는 이유

관절(Joint)은 두 강체 사이에서 어떤 움직임을 허용하고 어떤 움직임을 제한할지 정의한다.

![직육면체 몸체에 원기둥 바퀴 네 개를 붙인 로봇. 기본 도형만으로 만들었다.](https://www.sssrobotics.com/images/articles/isaac-sim-first-mobile-robot/image-02-robot.webp)

*직육면체 몸체에 원기둥 바퀴 네 개를 붙인 로봇. 기본 도형만으로 만들었다.*

| 관절 | 움직임 | 이번 실습에서의 역할 |
|---|---|---|
| Revolute Joint | 정해진 축을 기준으로 회전 | 몸체와 바퀴 연결 |
| Fixed Joint | 상대 위치와 방향을 고정 | 몸체와 센서 장착부 연결 |

회전 관절에는 연결할 두 강체(Body 0, Body 1)와 회전축, 각 강체를 기준으로 한 관절 좌표계가 필요하다. 이번 모델은 Body 0을 몸체, Body 1을 바퀴로 지정하고 Y축을 회전축으로 사용한다.

수업의 모델은 Y축 정렬을 위해 Local Rotation 0 = (0, 0, 0), Local Rotation 1 = (−90, 0, 0)으로 설정한다. 이러한 숫자는 바퀴에 적용한 초기 회전을 반영한 값이므로 다른 로봇에서는 해당 모델의 좌표계를 확인해야 한다.

### 3.4 Angular Drive는 바퀴의 모터를 표현한다

관절은 바퀴의 회전을 허용하지만 스스로 바퀴를 돌리지는 않는다. 원하는 속도로 관절을 움직이는 기능이 드라이브(Drive)이다. 회전 관절의 드라이브를 Angular Drive라고 한다.

목표 각속도와 현재 각속도의 차이에 대응하는 감쇠(Damping)를 설정하면 속도 추종 효과를 얻을 수 있다. 위치 추종 항인 Stiffness와 혼동하지 않는다. 수업 예제의 속도 제어에서는 뒤쪽 두 바퀴에 Damping 10,000, 시험 목표 속도 50°/s를 설정했다. 값은 수업 모델의 세팅이며 다른 질량, 관성, 단위, Drive 유형에서는 적정 설정이 달라진다.

50°/s는 약 0.873rad/s이다. 바퀴 반지름 0.375m를 곱하면 미끄러짐이 없다는 가정에서 바퀴의 선속도는 약 0.327m/s이며 4초 동안 약 1.31m 이동한다.

중요한 것은 속도 입력값의 단위이다. USD 회전 관절의 목표 속도는 도/초 단위를 사용하는 반면, 차동구동 제어기 및 일반 로봇 제어 API의 각속도는 라디안/초를 사용한다. 입력 창과 노드 문서의 단위를 확인한다.

## 4. 차동구동 제어와 OmniGraph

### 4.1 Articulation은 연결된 부품을 물리적으로 통합한다

몸체와 바퀴를 관절로 연결했다면 로봇을 하나의 관절 체계로 다루어야 한다. Articulation은 관절로 연결된 강체를 물리 엔진이 연관된 체계로 계산하는 구조이다. Articulation Root는 그 관절 체계의 시작을 지정한다.

Xform은 장면을 정리하는 계층이고 Articulation은 관절의 물리 계산에 관한 구조이다. 두 개념의 역할이 다르다.

### 4.2 원하는 속도를 바퀴 속도로 변환한다

첫날 배운 차동구동은 좌우 바퀴 속도 차이로 방향을 바꾸는 방식이다. 이번에는 다음 입력을 제어기에 연결한다.

- v: 로봇이 앞으로 이동할 선속도(m/s)
- ω: 로봇이 회전할 각속도(rad/s)
- r: 바퀴 반지름(m)
- L: 좌우 바퀴 중심 간격(m)

이상적 차동구동의 바퀴 각속도는 다음과 같다.

- 오른쪽 바퀴: ωR = (v + ω × L / 2) / r
- 왼쪽 바퀴: ωL = (v − ω × L / 2) / r

예를 들어 수업 모델에서 v=1m/s, ω=0rad/s라면 좌우 바퀴는 모두 약 2.67rad/s로 회전해야 한다. v=0, ω=1rad/s라면 오른쪽 약 +2rad/s, 왼쪽 약 −2rad/s가 된다.

이번 로봇은 앞바퀴도 고정된 회전 방향을 가지므로 회전할 때 지면에서 횡방향 미끄러짐이 발생할 수 있다. 따라서 이상적인 차동구동 수식으로 명령을 구하더라도 실제 물리 시뮬레이션에서 거리와 방향이 정확히 일치하지 않을 수 있다.

### 4.3 OmniGraph의 역할

OmniGraph는 기능을 수행하는 노드와 노드 사이 연결로 데이터 흐름을 표현하는 시스템이다. Action Graph의 실행 연결은 기능이 언제 실행되는지를, 데이터 연결은 어떤 정보가 전달되는지를 표현한다.

```mermaid
flowchart TD
    A["On Playback Tick: 실행 신호"] --> B["Differential Controller"]
    K["직접 입력 또는 WASD"] -->|"선속도와 각속도"| B
    B -->|"좌우 바퀴 속도"| C["Articulation Controller"]
    N["관절 이름 배열"] --> C
    C --> D["뒷바퀴 회전 관절과 드라이브"]
    D --> E["물리 엔진에서 로봇 이동"]
```

| 노드 | 역할 |
|---|---|
| On Playback Tick | 시뮬레이션 재생 중 실행 신호 제공 |
| Differential Controller | 이동·회전 명령을 좌우 바퀴의 각속도로 변환 |
| Make Array / ArrayNames | 제어할 관절의 이름과 순서를 구성 |
| Articulation Controller | 지정된 관절에 속도 명령 적용 |
| Read Keyboard State | 키 입력의 눌림 여부를 읽음 |

먼저 직접 선속도와 각속도를 입력해 전진 및 좌회전을 확인한다. 이후 WASD 입력을 연결하면 W/S는 전진과 후진, A/D는 좌우 회전 명령을 생성한다. 수업에서는 키 입력에 곱하는 선속도 계수 ScaleLinear를 1.5m/s로 조정했다. 회전 계수 ScaleAngular 역시 과도하지 않게 조절할 수 있다.

Isaac Sim 5.1 수업 PC에서 그래프 생성 메뉴의 Left/Right 관절 칸과 실제 출력 순서가 불일치하는 현상이 있었다. 해당 예제에서는 창의 Right 칸에 왼쪽 관절, Left 칸에 오른쪽 관절을 넣거나 ArrayNames를 실제 왼쪽→오른쪽 순서로 수정하여 해결했다. 이는 수업에서 관찰한 버전·그래프 특이사항이며 모든 버전에 일괄 적용하지 않는다. 반드시 작은 양의 회전 명령으로 방향을 검증한다.

## 5. 로봇에 센서를 장착한다

로봇이 움직이기만 한다면 주변 환경의 상태를 확인할 수 없다. 카메라와 라이다를 장착해 로봇이 관측하는 정보를 얻는다.

### 5.1 센서 장착부

로봇의 앞쪽에 Front_Sensor Xform을 만들고, 강체로 구성한 뒤 Fixed Joint로 몸체에 연결한다. 이로써 센서 묶음이 몸체와 물리적으로 함께 움직이도록 한다.

센서 지지대 Sensor_Mount에는 수업의 5.1 구성에서 충돌 형상만 부여한다. 부모 강체 아래에 별도의 강체를 잘못 중첩하면 물리 엔진에서 오류가 발생할 수 있다.

새 모델을 설계할 때는 센서 자세를 계산하기 쉬운 별도의 비스케일 Xform을 활용하는 방법도 있다. 본 예제에서는 수업과 같은 계층을 따르되 부모의 Scale 영향을 고려한다.

### 5.2 RGB 카메라

카메라는 색상 영상을 제공한다. 로봇이 바라보는 방향의 색상, 모양, 장애물 등을 확인할 수 있지만 RGB 영상 자체만으로 모든 물체의 거리를 직접 알 수 있는 것은 아니다.

카메라의 전방·상방 방향이 로봇의 진행 방향에 맞아야 한다. 수업 버전에서는 Sensor_Mount 아래 Robot_Camera의 Orient를 (90, −90, 0)으로 설정해 로봇 전방(+X)을 바라보도록 했다. 이 값은 해당 계층과 초기 카메라 회전에 한정된다.

Viewport에서 Robot_Camera 시점을 선택하면 로봇의 눈으로 보는 영상을 확인할 수 있다. 필요하면 Viewport를 추가하여 외부 관찰 화면과 로봇 시점 화면을 나란히 비교한다.

### 5.3 2D LiDAR

라이다(Light Detection and Ranging)는 빛을 이용한 거리 측정 센서이다. 2D 라이다는 특정 평면의 여러 방향에서 물체까지의 거리를 얻는다.

![빛이 물체에 닿은 곳마다 점이 찍히고, 점이 모이면 앞면의 윤곽이 보인다.](https://www.sssrobotics.com/images/articles/isaac-sim-first-mobile-robot/diagram-lidar.svg)

*빛이 물체에 닿은 곳마다 점이 찍히고, 점이 모이면 앞면의 윤곽이 보인다.*

이번 수업은 Isaac Sim 5.1에 제공되는 PhysX 라이다의 raycast 기반 구현을 사용한다. 이 방식은 물리 충돌 형상을 바탕으로 광선의 교차 거리 정보를 만든다. 화면에서 장애물이 보여도 충돌 형상이 없다면 그 장애물을 거리 데이터에서 발견하지 못할 수 있다.

| 비교 | RGB 카메라 | 2D PhysX LiDAR |
|---|---|---|
| 얻는 정보 | 색상 영상 | 방향별 거리 |
| 관측 기준 | 카메라 시야와 렌더링 | 센서 위치에서의 물리 충돌 형상 |
| 장점 | 물체의 색상·외형 관찰 | 장애물까지의 거리와 주변 구조 관찰 |
| 주의점 | 방향·시야·조명 | 설치 높이, 충돌 형상, 센서 범위 |

센서가 너무 낮으면 자기 로봇의 바퀴를 감지할 수 있으므로 설치 높이와 관측 범위를 확인한다. 수업에서는 Front_Sensor 아래 PhysX Rotating LiDAR를 만들고 로컬 Z를 0.1m로 설정했다. debug 표시인 drawLines와 drawPoints를 사용해 감지 상황을 시각적으로 확인했다.

이 방식은 실제 빛의 반사, 재질과 모든 센서 잡음을 그대로 재현하는 것이 아니다. 신규 Isaac Sim 버전에서는 PhysX SDK 라이다가 6.0부터 deprecated로 표시되므로 수업 재현과 신규 센서 구현을 구분한다.

![만든 로봇에 라이다를 달고 주변 물체를 감지한 장면. 물체에 닿은 광선만 색으로 표시된다.](https://www.sssrobotics.com/images/articles/isaac-sim-first-mobile-robot/image-03-lidar.webp)

*만든 로봇에 라이다를 달고 주변 물체를 감지한 장면. 물체에 닿은 광선만 색으로 표시된다.*

## 6. 가상 로봇의 데이터를 ROS 2로 보내는 이유

Isaac Sim에서 센서 영상을 확인했다면 다음 단계는 외부 로봇 소프트웨어가 동일한 데이터를 사용할 수 있도록 만드는 것이다.

ROS 2 Bridge는 Isaac Sim과 ROS 2 사이에서 지원되는 메시지 형식으로 데이터를 주고받게 한다. 시뮬레이터가 센서를 대신하더라도 ROS 2 프로그램은 해당 토픽을 구독해 데이터를 처리할 수 있다.

| 용어 | 의미 |
|---|---|
| Node | 독립적인 기능 단위 |
| Topic | 데이터가 발행되고 구독되는 이름 있는 통신 채널 |
| Message | 전달되는 데이터의 정해진 구조 |
| Publisher / Subscriber | 데이터를 보내는 쪽 / 받는 쪽 |
| Frame ID | 데이터가 어느 좌표계를 기준으로 표현되었는지 나타내는 이름 |
| Timestamp | 데이터가 측정된 시각 |
| QoS | 메시지 전달 신뢰성 등 통신 품질에 관련된 정책 |

### 6.1 LiDAR → LaserScan

```mermaid
flowchart TD
    A["On Playback Tick"] --> B["Isaac Read Lidar Beams"]
    B -->|"거리·각도·해상도 정보"| C["ROS2 Publish Laser Scan"]
    T["Isaac Read Simulation Time"] -->|"측정 시각"| C
    C -->|"scan_lidar"| D["ROS 2 LaserScan 토픽"]
    D --> E["RViz2 거리 데이터 표시"]
```

Isaac Read Lidar Beams가 가상 라이다를 읽고 ROS2 Publish Laser Scan이 ROS 2의 sensor_msgs/msg/LaserScan 형식으로 발행한다. 수업에서는 토픽 이름을 /scan_lidar, frame ID를 sim_lidar로 설정했다.

LaserScan 메시지에는 각도 범위, 각도 간격, 거리 범위, 각 방향에서 측정된 거리 등이 들어간다. 시간 정보도 포함하므로 후속 데이터 처리에서 측정 시각을 고려할 수 있다.

### 6.2 Camera → Image

```mermaid
flowchart TD
    A["On Playback Tick"] --> B["Isaac Create Render Product"]
    K["Robot_Camera"] --> B
    B -->|"렌더 제품 경로"| C["ROS2 Camera Helper"]
    C -->|"rgb"| D["ROS 2 Image 토픽"]
    D --> E["RViz2 영상 표시"]
```

Render Product는 어느 카메라와 어떤 렌더 출력으로 데이터를 생성할지 지정하는 구성 요소이다. ROS2 Camera Helper는 이 출력과 연결해 이미지 데이터를 ROS 2로 발행하는 파이프라인을 설정한다.

수업에서는 Type=rgb, Topic=/rgb, Frame ID=sim_camera를 사용했고, 영상 메시지는 sensor_msgs/msg/Image이다.

### 6.3 RViz2는 무엇을 보여 주는가?

RViz2는 ROS 2에서 전달되는 데이터를 표시하는 도구이다. Isaac Sim처럼 물리 세계를 생성하고 계산하는 시뮬레이터는 아니다.

RViz2에서 LaserScan을 표시할 때 Fixed Frame을 sim_lidar로 맞추면 라이다의 좌표계를 기준으로 측정값을 표현한다. 로봇에 붙어 있는 센서 좌표계가 기준이므로 로봇이 움직여도 화면의 기준점은 고정되고 환경이 움직이는 것처럼 보일 수 있다.

이 실습에서는 지도 기준 TF 트리를 아직 구성하지 않는다. 센서 프레임에서 스캔과 RGB 이미지가 표시되는 것이 목표이다. 지도 좌표의 위치를 알고 싶다면 이후 TF, 오도메트리, 위치추정과 연결해야 한다. 단순히 전체 TF 경고를 모두 정상으로 보는 것은 아니다.

## 7. 직접 따라가기: 실습 로드맵

수업 기준 환경은 Ubuntu 24.04 LTS, Isaac Sim 5.1, ROS 2 Jazzy이다. Day 01의 GPU 드라이버와 설치·호환성 확인을 완료한다. Isaac Sim 5.1은 공식 문서에서 지원 종료 릴리스로 표시되므로 새 개발에는 지원 중인 버전과 해당 센서·ROS 2 문서를 우선한다.

아래는 수업 자료를 그대로 복제하는 대신, 공개 Isaac Sim 기능으로 같은 목표를 재현하기 위한 핵심 순서이다. 설치 단계와 GUI 위치는 사용 버전에 맞춰 확인한다.

| 순서 | 목적 및 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1. 실행 | 설치된 Isaac Sim 실행, 새 Stage 열기 | Viewport, Stage, Property 확인 |
| 2. 물리 | Cube에 Physics Scene, Rigid Body, Collider 추가 후 Ground Plane 생성 | 큐브가 낙하한 뒤 바닥에 정지 |
| 3. 몸체 | SimpleRobot Xform과 몸체 생성, 네 바퀴 배치 | 로봇 전체를 부모 Xform으로 이동 가능 |
| 4. 관절 | 각 바퀴에 강체·충돌 형상, 몸체와 Revolute Joint 연결, 축과 로컬 좌표 확인 | 바퀴가 몸체에 연결되고 올바른 축으로 회전 |
| 5. 구동 | 뒤쪽 두 관절에 Angular Drive 설정, 작은 속도로 직진·회전 시험 | 이동 방향 확인 후 수동 목표 속도를 0으로 복귀 |
| 6. 관절 통합 | Articulation Root 설정 | 관절 체계를 제어 대상으로 식별할 수 있음 |
| 7. 차동 제어 | Differential Controller + Articulation Controller 그래프 구성, r=0.375m, L=1.5m | v>0이면 전진, ω>0이면 좌회전 |
| 8. 키보드 | WASD 입력을 기존 제어기에 연결하거나 중복되지 않게 그래프 재생성 | W/S와 A/D가 기대 방향으로 작동 |
| 9. 센서 장착 | 전방 센서 Xform과 Fixed Joint, 센서 지지대 충돌체 | 주행 중 센서가 몸체와 함께 이동 |
| 10. 카메라 | RGB Camera 설정, 로봇 시점으로 확인 | 전방 장애물이 정상 방향으로 보임 |
| 11. 라이다 | 2D PhysX LiDAR 생성, 장애물의 Collider 설정, debug 표시 확인 | 거리선이 장애물에서 끝남 |
| 12. ROS 2 연결 | ROS 2 환경을 불러온 터미널에서 Isaac Sim 실행, Bridge 활성 확인 | 시뮬레이터와 ROS 2 환경 준비 완료 |
| 13. 라이다 발행 | Read Lidar Beams와 Publish Laser Scan, Simulation Time 연결 | /scan_lidar 데이터 수신 |
| 14. 영상 발행 | Create Render Product와 Camera Helper 연결 | /rgb 영상 수신 |
| 15. 시각화·저장 | RViz2의 Fixed Frame 및 QoS 확인, LaserScan·Image 추가, 직접 만든 USD 저장 | 영상과 스캔이 표시되고 주행에 따라 변화 |

### ROS 2 데이터 확인 명령

ROS 2 Jazzy를 설치한 Ubuntu 환경의 새 터미널에서 다음 명령으로 현재 토픽과 데이터를 확인한다. Isaac Sim은 별도의 ROS 2 환경을 불러온 터미널에서 실행하고 Play 상태여야 한다.

```bash
source /opt/ros/jazzy/setup.bash
echo "$ROS_DOMAIN_ID"
ros2 topic list
ros2 topic hz /scan_lidar
```

주기 확인 명령을 Ctrl+C로 종료한 뒤 다음을 실행한다.

```bash
ros2 topic echo /scan_lidar --once
ros2 topic echo /rgb --once --field header
rviz2
```

Isaac Sim과 RViz2의 ROS_DOMAIN_ID는 같아야 한다. 센서 토픽이 존재하지만 데이터가 표시되지 않으면 QoS 신뢰성 정책도 비교한다. 수업 RViz 설정 파일에서는 LaserScan과 Image의 Reliability Policy를 Best Effort로 사용했다.

### 버전에 따라 확인해야 할 세 가지 사항

| 항목 | 수업의 Isaac Sim 5.1 설정 | 이유 |
|---|---|---|
| 좌우 관절 이름 | 그래프에서 실제 좌우 순서를 확인하고 필요 시 수정 | 회전 방향 반전 방지 |
| Sensor_Mount | Collider만 추가, 독립 Rigid Body 추가하지 않음 | 중첩 강체 오류 방지 |
| Robot_Camera | 예제 계층에서 Orient (90, −90, 0) | 전방 영상 방향 맞춤 |

이는 수업 PC에서 확인한 값이다. 메뉴 명칭과 동작은 사용 중인 빌드에 따라 확인한다. 오류 발생 시 해당 단계, Isaac Sim/ROS 2 버전, Stage 계층과 속성 화면, 에러 메시지를 기록하고 원인을 확인한다.

### 종합 미션

장애물 다섯 개 이상을 배치하여 약 2.5m 폭의 통로를 만들고, 목표 상자 앞 1m 이내에 충돌 없이 정지한다. 먼저 3D 장면을 보면서 조종한 뒤 RViz2의 영상과 라이다 정보만 보고 같은 경로를 주행한다. 두 시험의 시간, 충돌 여부와 최종 거리, 조종할 때 어려웠던 점을 비교한다.

이는 사람이 원격 조작하는 시험이다. 자체 경로계획이나 자동 회피를 구현한 것은 아니다. 향후 SIL 테스트와 Nav2를 사용하면 사람이 조종하던 기능을 로봇 소프트웨어가 담당하는 흐름으로 확장할 수 있다.

## 8. 수업 시연 결과와 엔지니어링 관찰

| 수업 조건 | 강사 시연 자료의 결과 | 이상적 모델과 비교 |
|---|---|---|
| 양쪽 바퀴 50°/s, 4초 | 1.265m 전진 | 이상적 약 1.31m |
| 왼쪽 +50°/s, 오른쪽 −50°/s, 4초 | 오른쪽 18.8° 회전 | 4륜의 접촉·미끄러짐 영향 |
| 차동 제어기 선속도 1m/s, 3초 | 2.78m 전진 | 이상적 3m |
| 회전 명령 +1rad/s, 3초 | 수정된 관절 순서에서 왼쪽 13.2° 회전 | 실제 응답은 명령 적분과 다름 |
| W 입력, 선속도 계수 1.5m/s, 2초 | 2.63m 전진 | 이상적 3m |
| LiDAR 데이터 | /scan_lidar 약 22~26Hz, 수업 설정상 360° 및 0.4° 간격, 거리 범위 약 0.4~100m | PC 및 센서 설정에 따라 달라짐 |
| RGB 영상 | 640×480, rgb8 | 수업 렌더 제품 설정에 해당 |

위 수치는 강사 시연 자료에 기재된 결과이며 본 연구노트 작성 과정에서 Isaac Sim을 다시 실행하여 측정한 수치는 아니다. 이상적 이동 거리만 수식으로 확인했다. 실물 로봇의 성능을 의미하지도 않는다.

시뮬레이터 안에서도 접촉, 관절 속도 추종, 마찰과 시간 간격에 의해 이론적 운동과 관찰값이 달라질 수 있다. 이 차이를 기록하고 원인을 분리하는 일이 연구의 기반이다.

휴머노이드 프로젝트에도 동일한 원리가 적용된다. 다리나 팔을 구성할 때 외형보다 강체, 관절의 축, 질량과 관성, 드라이브, 접촉 형상, 센서 좌표계를 올바르게 설정하는 것이 중요하다. 시뮬레이션과 실물의 각 관절 응답을 비교하려면 이러한 조건을 먼저 명확히 정의해야 한다.

## 9. 헷갈리기 쉬운 점

| 개념 | 차이 |
|---|---|
| Mesh vs Collider | 렌더링 형태와 충돌 검사 형상 |
| Xform vs Articulation | 장면 변환 계층과 관절 물리 체계 |
| Rigid Body vs Joint | 개별 물리 강체와 두 강체 사이의 운동 제약 |
| Joint vs Drive | 허용되는 움직임과 움직임에 가해지는 구동 |
| Revolute Joint vs Fixed Joint | 축을 중심으로 회전 / 상대 자세 고정 |
| Differential Controller vs Articulation Controller | 목표 속도 변환 / 실제 관절 명령 전달 |
| Camera vs LiDAR | 영상 정보 / 거리 정보 |
| Isaac Sim vs RViz2 | 물리·센서 데이터 생성 / ROS 2 데이터 시각화 |
| frame_id vs TF | 메시지의 기준 좌표계 이름 / 좌표계 사이 변환 정보 |
| WASD 조종 vs 자율주행 | 사람이 명령 / 로봇 소프트웨어가 판단·계획 |

## 10. 핵심 용어 정리

| 용어 | 한 줄 정의 |
|---|---|
| Stage / Prim | USD 장면 전체 / 장면의 요소 |
| Xform | 좌표 변환으로 하위 요소를 관리하는 Prim |
| Physics Scene | 물리 해석의 환경 설정 |
| Rigid Body | 힘과 운동을 계산하는 강체 |
| Collider | 접촉과 충돌을 계산하기 위한 형상 |
| Revolute Joint | 지정된 축의 회전만 허용하는 관절 |
| Fixed Joint | 두 부품의 상대 자세를 고정하는 관절 |
| Angular Drive | 회전 관절의 목표 상태를 추종하는 구동 기능 |
| Damping | 속도 차이에 대응하는 드라이브의 감쇠 계수 |
| Articulation Root | 관절 물리 체계의 시작을 지정하는 설정 |
| Differential Controller | 목표 선속도와 각속도를 바퀴 속도로 변환하는 제어기 |
| OmniGraph / Action Graph | 노드 연결로 로직과 데이터 흐름을 구성하는 시스템 / 실행 그래프 |
| PhysX LiDAR | 물리 충돌 형상과 광선 교차로 거리를 계산하는 가상 센서 |
| Render Product | 카메라 렌더 출력과 센서 데이터 생성에 사용하는 구성 |
| ROS 2 Bridge | 시뮬레이터와 ROS 2가 메시지를 주고받도록 연결하는 기능 |
| LaserScan / Image | 2D 거리 스캔 / 영상의 ROS 2 메시지 유형 |
| Frame ID / Fixed Frame | 데이터 기준 좌표계 이름 / RViz2의 표시 기준 좌표계 |
| RViz2 | ROS 2 센서 및 로봇 데이터를 표시하는 도구 |

### 스스로 점검하기

<details>
<summary>1. 큐브를 만들었는데 Play를 눌러도 낙하하지 않는 이유는 무엇인가?</summary>

화면에 모양만 생성되었을 수 있다. Physics Scene의 중력 조건과 큐브의 Rigid Body 설정을 확인한다. 바닥과 상호작용하려면 양쪽의 충돌 형상도 확인해야 한다.

</details>

<details>
<summary>2. 몸체와 바퀴를 동일한 Xform 아래에 두면 물리적으로 연결되는가?</summary>

계층은 배치와 변환을 관리한다. 각각 강체인 몸체와 바퀴 사이의 물리적 움직임은 별도의 Joint로 정의해야 한다.

</details>

<details>
<summary>3. Revolute Joint와 Angular Drive의 역할은 어떻게 다른가?</summary>

관절은 정해진 축의 회전을 허용하고 드라이브는 그 관절을 목표 위치 또는 속도로 움직이도록 힘이나 토크를 만들어 낸다.

</details>

<details>
<summary>4. 차동구동 제어기의 바퀴 반지름과 간격이 중요한 이유는?</summary>

두 값은 입력된 이동 및 회전 속도를 바퀴 각속도로 계산하는 데 사용된다. 실제 모델과 다르면 기대와 다른 속도나 방향으로 움직일 수 있다.

</details>

<details>
<summary>5. 이론상 회전해야 하는 각도와 물리 시뮬레이션에서 관찰한 각도가 다른 이유는?</summary>

4륜 모델이 회전하는 동안 접촉면의 횡방향 미끄러짐, 마찰, 드라이브 추종 및 물리 계산의 영향이 생길 수 있다. 먼저 관절 방향이 올바른지도 확인한다.

</details>

<details>
<summary>6. Omnigraph에서 Differential Controller와 Articulation Controller가 각각 필요한 이유는?</summary>

첫 번째는 로봇의 목표 속도를 바퀴에 필요한 각속도로 바꾸고, 두 번째는 계산된 속도를 지정한 물리 관절에 전달한다.

</details>

<details>
<summary>7. PhysX 라이다가 눈에 보이는 장애물을 발견하지 못할 수 있는 이유는?</summary>

수업의 PhysX 라이다는 물리 충돌 형상을 이용한다. 화면에만 보이는 Mesh에 Collider가 없으면 거리 측정에서 빠질 수 있다.

</details>

<details>
<summary>8. 센서 토픽의 이름과 Frame ID는 어떻게 다른가?</summary>

토픽 이름은 통신 채널을 지정하고 Frame ID는 데이터의 좌표계 기준을 나타낸다. 동일한 토픽이어도 기준 좌표계를 알아야 올바르게 표시할 수 있다.

</details>

<details>
<summary>9. RViz2에서 로봇이 가만히 있고 장애물이 움직이는 것처럼 보이는 이유는?</summary>

Fixed Frame을 로봇에 붙어 있는 sim_lidar로 설정했기 때문이다. 지도에 고정된 좌표계에서 로봇 위치까지 표현하려면 TF와 위치 관련 데이터가 필요하다.

</details>

<details>
<summary>10. 카메라와 라이다가 RViz2에 보이면 자율주행이 완성되었는가?</summary>

아니다. 센서 데이터의 생성과 통신을 검증한 단계이다. 자율주행을 위해서는 위치추정, 지도, 경로계획, 장애물 회피 및 제어가 추가로 필요하다.

</details>

## 11. 다음 글

3일차에는 직접 도형으로 조립하던 방식을 넘어 URDF 로봇 모델을 Isaac Sim으로 가져오고 물리와 센서를 구성한다. 오늘 직접 설정한 강체, 관절, 드라이브와 Articulation Root가 모델 불러오기에서 어떤 역할을 하는지 비교한다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편) · 지금 읽는 글</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2 (이 글)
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

- NVIDIA DLI Robotics Foundations, Day 02: Simulating Your First Robot in Isaac Sim (학습 자료; 개념, 실습 순서 및 강사 시연 수치 참고)
- [NVIDIA DLI — Building Your First Robot in Isaac Sim](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/building-your-first-robot-in-isaac-sim/index.html)
- [NVIDIA Isaac Sim 5.1 — Mobile Robot Controllers](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/robot_simulation/mobile_robot_controllers.html)
- [NVIDIA Isaac Sim 5.1 — OmniGraph Shortcuts](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/omnigraph/omnigraph_shortcuts.html)
- [NVIDIA Isaac Sim 5.1 — PhysX SDK LiDAR](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/sensors/isaacsim_sensors_physx_lidar.html)
- [NVIDIA Isaac Sim 5.1 — ROS 2 Installation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/installation/install_ros.html)
- [NVIDIA Isaac Sim 5.1 — ROS2 Camera Helper](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/py/source/extensions/isaacsim.ros2.bridge/docs/ogn/OgnROS2CameraHelper.html)
- [NVIDIA Isaac Sim 5.1 — ROS 2 Troubleshooting](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/troubleshooting.html)
