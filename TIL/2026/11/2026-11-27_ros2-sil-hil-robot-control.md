<!-- notion-to-github-managed -->
<!-- notion-page-id: 435d9e129df7811d9c2fc2c7deb5a02b -->

# ROS 2 로봇 제어와 SIL·HIL: 시뮬레이션에서 실제 컴퓨터까지

> - **날짜 :** 2026-11-27
> - **내용 :** ROS 2의 노드·토픽·Twist 속도 명령이 Isaac Sim 로봇을 구동하는 흐름을 설명한다. SIL과 HIL의 차이, OmniGraph와 Python API의 역할, 시뮬레이션 검증에서 실제 로봇 컴퓨터로 이어지는 순서를 초보자 눈높이로 정리한다.

학습일: 2026-11-27

---

## 요약

- ROS 2 노드는 작업을 수행하는 프로그램이고, 토픽은 노드 사이에 메시지가 오가는 이름 있는 통로다.
- 이동로봇 제어에서는 `/cmd_vel`의 `Twist` 메시지가 선속도와 회전속도를 전달한다. Isaac Sim의 Action Graph가 이 명령을 바퀴 속도로 바꿔 로봇을 움직인다.
- SIL은 시뮬레이터 안의 가상 로봇으로 소프트웨어 논리를 시험한다. HIL은 시뮬레이션 환경에 실제 로봇 컴퓨터를 연결해 성능·메모리·통신 지연을 확인한다.
- 시뮬레이션은 실제 시험을 대체하는 최종 증명이 아니다. 안전하고 반복 가능한 확인을 거쳐 실물 테스트로 이어지는 개발 단계다.

**English summary:** This note introduces the ROS 2 node, topic, and Twist command flow used to drive a robot in Isaac Sim. It compares software-in-the-loop (SIL) testing with hardware-in-the-loop (HIL), and explains where OmniGraph and Python APIs fit in a repeatable workflow from simulation to real robot hardware.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

3일차에는 센서 데이터를 ROS 2로 내보내는 방향을 보았다. 이번에는 ROS 2가 보낸 명령을 시뮬레이터의 로봇이 받는 반대 방향을 살핀다. 먼저 메시지 흐름을 이해하고, 실물 하드웨어 없이 시험하는 SIL과 실제 로봇 컴퓨터까지 포함하는 HIL을 비교한다. 그 뒤 OmniGraph와 Python으로 동작을 연결하는 방법을 보고, 짧은 실습 로드맵으로 마무리한다.

## 1. ROS 2는 프로그램 사이에 정해진 메시지를 주고받게 한다

로봇을 키보드로 움직이는 프로그램과 모터를 제어하는 프로그램은 서로 다른 일을 한다. 두 프로그램이 각자 직접 연결되면 시스템이 복잡해지고, 키보드 입력 방식을 바꿀 때 로봇 제어기까지 고쳐야 할 수 있다. ROS 2는 이 사이에 표준 메시지와 통신 통로를 두어 프로그램을 느슨하게 연결한다.

![키보드 노드가 보낸 속도 명령이 토픽을 거쳐 로봇 제어 노드에 도착한다.](https://www.sssrobotics.com/images/articles/ros2-sil-hil-robot-control/diagram-topic.svg)

*키보드 노드가 보낸 속도 명령이 토픽을 거쳐 로봇 제어 노드에 도착한다.*

| 용어 | 쉽게 말하면 | 이동로봇 예 |
|---|---|---|
| 노드(Node) | 한 가지 일을 맡은 프로그램 | 키 입력을 속도 명령으로 만드는 teleop 노드 |
| 토픽(Topic) | 메시지가 오가는 이름 있는 통로 | `/cmd_vel` 속도 명령 통로 |
| 메시지(Message) | 통로로 전달되는 정해진 데이터 모양 | `geometry_msgs/Twist` 선속도와 각속도 |
| 발행(Publish) | 메시지를 보내는 동작 | teleop 노드가 속도를 보낸다. |
| 구독(Subscribe) | 토픽을 듣고 메시지를 받는 동작 | 시뮬레이터 Action Graph가 속도를 받는다. |

송신 프로그램과 수신 프로그램이 같은 토픽 이름과 메시지 형식을 약속하면, 내부 구현이 달라도 연결될 수 있다. 같은 ROS 2 속도 입력을 시뮬레이션과 실물 로봇의 제어기에 차례로 연결할 수 있는 이유다. 다만 좌표축, 속도 단위, 로봇 모델, 안전 제한까지 자동으로 맞춰 주는 것은 아니다.

```mermaid
flowchart LR
    A["키보드·자율주행 노드"] -->|"/cmd_vel · Twist"| B["ROS 2 통신"]
    B --> C["Isaac Sim ROS 2 구독"]
    C --> D["속도 명령을 바퀴 목표로 변환"]
    D --> E["가상 로봇 구동"]
    E --> F["실제 로봇 컴퓨터로 연결해 HIL 검증"]
```

## 2. Twist 명령은 로봇에게 원하는 속도를 말한다

`geometry_msgs/Twist`는 선속도와 회전속도를 담는다. 차동구동 로봇은 보통 `linear.x`로 앞뒤 이동을, `angular.z`로 위에서 볼 때 좌우 회전을 지정한다. 다른 축의 값은 바닥에서 움직이는 차동구동 로봇에 쓰지 않는 경우 0이다.

| 성분 | 뜻 | 차동구동 로봇에서의 예 |
|---|---|---|
| `linear.x` | 앞뒤 선속도(m/s) | 양수면 전진, 음수면 후진 |
| `linear.y` | 좌우 선속도(m/s) | 일반 차동구동 바퀴는 직접 사용하지 않는다. |
| `angular.z` | 수직축 회전속도(rad/s) | 양수면 위에서 보았을 때 왼쪽으로 도는 방향 |

예를 들어 `linear.x = 0.2`는 초당 0.2미터의 전진 속도 목표다. `angular.z = 0.5`는 초당 0.5라디안의 회전 속도 목표다. 이 값들은 명령이지, 로봇이 실제로 정확히 그 속도에 도달했다는 측정값은 아니다. 바퀴 미끄러짐, 물리 설정, 제한 속도, 제어기 응답에 따라 실제 움직임은 달라진다.

시뮬레이터는 컴퓨터의 실제 시계와 다른 속도로 실행될 수 있다. ROS 2의 `/clock`과 `use_sim_time`은 시뮬레이션에 연결된 노드가 시뮬레이터 시간 기준으로 움직이게 한다. 실시간에 민감한 센서 처리나 ROS 2 알고리즘에서는 시뮬레이션 시간 사용 여부를 노드마다 확인해야 한다. 단순한 키보드 속도 명령을 시험할 때는 필요하지 않을 수 있다.

## 3. SIL은 실제 로봇을 만들기 전 소프트웨어를 시험한다

소프트웨어 인 더 루프(Software-in-the-Loop, SIL)는 제어·인식·계획 소프트웨어를 가상 환경의 로봇과 연결해 시험하는 방식이다. 로봇의 몸체와 센서는 시뮬레이터가 맡고, 소프트웨어는 개발 PC에서 실행한다.

처음부터 실물 로봇으로만 시험하면 배터리, 공간, 안전 담당자, 장비 준비가 필요하고 같은 위험 상황을 반복하기 어렵다. 시뮬레이션에서는 조명이나 물체 위치, 장애물 같은 조건을 바꾸어 똑같은 시험을 되풀이하고, 오류를 더 낮은 비용과 위험으로 찾을 수 있다.

SIL에서 잘 동작한다는 사실만으로 실물 로봇에서도 안전하고 정확하다고 확정할 수는 없다. 시뮬레이터가 단순화한 마찰, 지연, 센서 오차, 케이블·접촉 특성이 실제와 다를 수 있다. 따라서 SIL은 실물 시험의 준비를 돕는 검증 단계로 이해해야 한다.

## 4. HIL은 실제 로봇 컴퓨터를 시뮬레이션에 연결한다

하드웨어 인 더 루프(Hardware-in-the-Loop, HIL)는 시뮬레이션 환경은 유지하면서 제어·인식 소프트웨어의 일부를 실제 로봇 컴퓨터에서 실행하는 방식이다. 시뮬레이터가 카메라 같은 센서 데이터를 보내고, 실제 컴퓨터가 처리 결과나 제어 명령을 다시 시뮬레이션으로 보낸다.

![SIL은 PC 한 대에서 모두 돌고, HIL은 인식과 제어 코드가 실제 로봇 컴퓨터에서 돈다.](https://www.sssrobotics.com/images/articles/ros2-sil-hil-robot-control/diagram-silhil.svg)

*SIL은 PC 한 대에서 모두 돌고, HIL은 인식과 제어 코드가 실제 로봇 컴퓨터에서 돈다.*

SIL과 HIL은 하드웨어가 어디에 있느냐가 다르다. SIL은 소프트웨어가 개발 PC에서 돌고, HIL은 실제 로봇 컴퓨터(예: NVIDIA Jetson)에서 돈다. HIL에서는 개발 PC에서 가려졌던 메모리 부족, 처리 속도, 전력, 네트워크 지연과 메시지 손실을 살펴볼 수 있다.

| 구분 | SIL | HIL |
|---|---|---|
| 환경 | 가상 환경 | 가상 환경 |
| 로봇 하드웨어 | 가상 로봇 | 실제 로봇 컴퓨터를 포함 |
| 소프트웨어가 실행되는 곳 | 개발 PC 또는 시뮬레이터와 같은 컴퓨터 | Jetson 등 실제 배치 대상 컴퓨터 |
| 확인하는 문제 | 알고리즘의 논리, 명령과 상태의 흐름 | 실제 장치의 속도·메모리·전력·통신 특성 |
| 일반적인 순서 | 초기 단계에서 사용 | SIL 이후 실제 장비 시험 전에 사용 |

Jetson은 로봇이나 카메라 가까이에서 AI 연산을 수행하는 소형 GPU 컴퓨터다. 어떤 Jetson 모듈이 적합한지는 제품명만으로 결정되지 않는다. 처리해야 하는 모델과 카메라 수, 필요한 프레임 속도, 메모리, 전력 한도를 기준으로 실측해야 한다. 제품 세대와 사양은 달라질 수 있으므로 구매·설계 시점의 NVIDIA 공식 자료를 확인한다.

```mermaid
flowchart LR
    A["Isaac Sim: 가상 환경·센서 데이터"] -->|"영상·센서 메시지"| B["실제 로봇 컴퓨터 / Jetson"]
    B -->|"인식 결과·제어 명령"| C["시뮬레이션 속 가상 로봇"]
    C --> D["지연·연산량·동작 결과 측정"]
```

HIL에서도 전체 실물 로봇을 모두 갖추지 않고 컴퓨터와 일부 입출력만 연결할 수 있다. 강의 환경처럼 Jetson 대신 다른 PC를 사용하더라도 두 컴퓨터가 센서 메시지를 주고받고 처리 자원을 시험하면 HIL의 데이터 흐름을 학습할 수 있다. 다만 실제 로봇 컴퓨터의 전력·열·메모리 특성은 그 장비를 연결해야 알 수 있다.

## 5. Isaac Sim에서 ROS 2 명령은 Action Graph로 로봇을 움직인다

OmniGraph의 Action Graph는 데이터와 실행 신호가 흐르는 노드 그래프다. 각 노드는 한 가지 역할을 맡고, 노드 사이 선은 데이터나 실행 순서를 전달한다. 모든 기능을 하나의 거대한 프로그램으로 작성하는 대신, 명령을 받고 변환하고 관절에 전달하는 과정을 단계별로 볼 수 있다.

![Nova Carter를 움직이는 Action Graph. 왼쪽에서 받은 명령이 선을 따라 오른쪽 관절 제어기로 간다.](https://www.sssrobotics.com/images/articles/ros2-sil-hil-robot-control/image-01-graph.webp)

*Nova Carter를 움직이는 Action Graph. 왼쪽에서 받은 명령이 선을 따라 오른쪽 관절 제어기로 간다.*

차동구동 로봇 제어 그래프의 핵심은 다음과 같다.

1. 재생 중 매 프레임 그래프를 실행한다.
2. ROS 2 구독 노드가 `/cmd_vel`에서 `Twist` 메시지를 받는다.
3. 선속도와 회전속도를 각 축 값으로 나눈다.
4. 차동구동 계산기가 두 바퀴의 목표 속도로 변환한다.
5. 바퀴 관절 이름과 속도 배열을 관절 제어기로 보낸다.
6. 관절 제어기가 목표값을 로봇 관절에 적용한다.

```mermaid
flowchart LR
    A["Playback Tick"] --> B["ROS 2 Subscribe Twist"]
    B --> C["linear.x · angular.z 분리"]
    C --> D["Differential Controller"]
    D --> E["좌·우 바퀴 속도 배열"]
    E --> F["Articulation Controller"]
    F --> G["Nova Carter 바퀴 관절"]
```

그래프가 연결되었다고 해도 로봇이 꼭 움직이지는 않는다. 속도 제한, 바퀴 반지름과 바퀴 사이 거리, 관절 이름, 로봇의 Articulation Root가 정확해야 한다. ROS 2의 메시지 단위와 장면의 단위가 다르면 스케일 변환이 필요할 수 있다. 노드 하나의 입력 배열 크기가 관절 이름 개수와 다르거나 왼쪽·오른쪽 관절을 잘못 지정하면 경고가 나오거나 주행 방향이 틀어진다.

처음에는 낮은 속도로 직진과 제자리 회전을 각각 시험한다. 그 다음 정지 명령이 제대로 적용되는지 확인하고, 장애물에 닿을 때 물리 충돌이 일어나는지 본다. 수업에서 확인한 Nova Carter의 바퀴 치수와 관절명은 해당 에셋의 예시다. 다른 로봇으로 그래프를 옮길 때는 실제 에셋의 바퀴 치수와 관절명을 찾아 넣는다.

![키보드 명령을 받아 Nova Carter가 달리는 Isaac Sim 장면.](https://www.sssrobotics.com/images/articles/ros2-sil-hil-robot-control/image-02-drive.webp)

*키보드 명령을 받아 Nova Carter가 달리는 Isaac Sim 장면.*

## 6. Python API는 반복 작업을 자동화하고 장면을 다룬다

시각적 그래프는 데이터 흐름을 눈으로 확인하기 쉽고, Python은 장면 생성이나 반복 작업을 코드로 자동화하기 좋다. Isaac Sim의 Script Editor는 실행 중인 시뮬레이터 내부에서 코드를 실행한다. 여러 탭은 하나의 Python 실행 환경을 공유할 수 있다.

USD API는 USD 장면의 프림, 속성과 물리 스키마를 세밀하게 설정한다. 반면 Isaac Sim Core API는 로봇 시뮬레이션에서 자주 쓰는 물체 생성이나 바닥 구성 같은 작업을 더 적은 코드로 수행하도록 도와준다. Core API가 간단하다는 것은 기능이 같은 수준으로 세밀하다는 뜻은 아니다. 상황에 따라 편리한 추상화와 직접적인 세부 제어 중 선택한다.

| 접근 방식 | 이해하기 쉬운 비유 | 강점 | 살펴볼 점 |
|---|---|---|---|
| OmniGraph | 신호선이 보이는 블록도 | 노드 사이 데이터 흐름을 확인하기 쉽다. | 입력·출력 이름과 실행 순서가 맞아야 한다. |
| USD API | 장면 요소를 직접 조립 | 프림과 물리 속성을 세부적으로 지정한다. | 설정할 항목이 많아 코드가 길어질 수 있다. |
| Isaac Sim Core API | 자주 쓰는 작업을 묶은 도구 | 물체와 로봇 시뮬레이션을 빠르게 시작한다. | API 이름과 버전 변경을 공식 문서로 확인한다. |
| ROS 2 패키지 | 이미 있는 로봇 소프트웨어 연결 | Nav2·인식 노드를 재사용해 시스템 수준을 시험한다. | 메시지·시간·QoS·네트워크 설정을 맞춰야 한다. |

같은 작업을 USD API와 Core API로 한 번씩 구현해 보면 어느 계층에서 어떤 기본값이 추가되는지 이해할 수 있다. 예를 들어 바닥과 상자를 만들고 떨어뜨릴 때, 직접 USD API를 사용하면 물리 장면과 강체·충돌 속성을 더 명시적으로 설정한다. 고수준 Core API는 자주 필요한 설정을 대신해 간결한 작성이 가능하다.

## 7. 오래된 ROS 2·Isaac Sim 버전의 안내를 그대로 복사하지 않는다

수업 자료와 NVIDIA 공개 튜토리얼은 서로 다른 시점의 Isaac Sim과 ROS 2를 기준으로 만들어질 수 있다. 이 과정의 실습은 Isaac Sim 5.1과 ROS 2 Jazzy를 기준으로 했으며, NVIDIA 공식 일부 실습 페이지는 다른 버전과 배포판을 다룬다. 따라서 메뉴 이름, 에셋 위치, Python 모듈 경로, 실행 명령이 그대로 맞지 않을 수 있다.

특히 Python API의 모듈 이름은 버전 변경에 따라 바뀔 수 있다. 예전 예제에서 보이는 `omni.isaac.*` 경로를 최신 코드에 그대로 복사하기보다 설치된 Isaac Sim 버전의 API 문서와 예제에서 현재 경로를 확인한다. ROS 2 배포판도 시뮬레이터의 브리지와 맞는지 검토한다.

시뮬레이션 시간과 실제 시간이 다르다는 점도 잊지 않는다. 센서 데이터, 메시지 타임스탬프, 제어 루프가 서로 다른 시계를 쓰면 오래된 메시지를 현재 상태로 오해할 수 있다. Nav2나 시간에 민감한 노드에서는 `/clock`, `use_sim_time`, 메시지 타임스탬프를 같이 확인한다.

## 8. SIL·HIL은 실제 로봇으로 가는 연속적인 검증 단계다

SIL은 명령과 알고리즘의 흐름을 빠르게 반복해 보는 단계다. HIL은 소프트웨어를 실제 배치 대상 컴퓨터로 옮겨 연산량과 통신 특성을 확인하는 단계다. 이후 실제 로봇과 현실 환경에서 안전하게 검증해야 한다.

```mermaid
flowchart LR
    A["SIL: 개발 PC + 가상 로봇"] --> B["HIL: 로봇 컴퓨터 + 가상 환경"]
    B --> C["제한된 실물 시험"]
    C --> D["실측 차이를 시뮬레이션에 반영"]
    D --> A
```

시뮬레이션 장면은 완벽한 현실 복제본이 아니라 시험을 반복하고 조건을 통제하는 모델이다. 로봇의 실제 질량, 관성, 마찰, 카메라 지연, 네트워크 지연이 다르면 같은 ROS 2 명령에도 결과가 달라진다. 실물 데이터와 시뮬레이션 결과를 비교해 차이를 줄이는 과정이 Sim-to-Real의 일부다.

## 9. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["Isaac Sim·ROS 2 호환 환경 준비"] --> B["공식 차동구동 로봇 장면 열기"]
    B --> C["/cmd_vel 구독 흐름 구성"]
    C --> D["Twist를 바퀴 속도로 변환"]
    D --> E["저속 직진·회전·정지 시험"]
    E --> F["Python API로 단순 장면 생성"]
    F --> G["SIL 결과와 한계 기록"]
    G --> H["필요하면 실제 컴퓨터 연결 HIL로 확장"]
```

### 필요 환경

- OS와 GPU: 설치하려는 Isaac Sim 버전의 공식 요구사항을 만족하는 PC와 NVIDIA GPU를 확인한다.
- Isaac Sim과 ROS 2: ROS 2 Bridge와 ROS 배포판의 호환 관계를 설치할 버전의 NVIDIA 문서에서 확인한다. 이 자료의 실습 관찰값은 Isaac Sim 5.1·ROS 2 Jazzy 기준이다.
- 로봇: 수업 전용 에셋 대신 Isaac Sim의 공개 Nova Carter 예제 또는 공식 모바일 로봇 예제를 사용한다. 에셋 이름과 센서 구성은 버전에 따라 달라질 수 있다.
- HIL 확장: 별도의 Jetson 또는 로봇 컴퓨터와 같은 네트워크가 필요하다. 처음에는 개발 PC 한 대에서 SIL부터 확인한다.
- 설치나 GUI 메뉴 이름은 버전마다 달라질 수 있으므로 공식 설치·튜토리얼 문서를 기준으로 한다.

| 순서 | 목적 · 핵심 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | 호환되는 Isaac Sim과 ROS 2 환경을 확인하고 공개 로봇 장면을 연다. | 로봇이 중력과 바닥 충돌을 포함해 안정적으로 놓인다. |
| 2 | ROS 2 노드가 `/cmd_vel`에 `Twist` 속도 명령을 보내게 한다. | 시뮬레이터에서 해당 토픽을 구독하는 흐름이 확인된다. |
| 3 | Action Graph에서 메시지를 차동구동 속도와 바퀴 관절명으로 변환한다. | 낮은 속도로 직진·회전하고 정지 명령에도 반응한다. |
| 4 | 같은 장면을 간단한 Python API 작업으로 구성해 본다. | 바닥·물체·강체를 생성하고 물리 실행으로 물체가 떨어진다. |
| 5 | 시험 조건과 차이를 기록한 뒤, 별도 컴퓨터를 연결해 HIL로 확장한다. | 다른 컴퓨터가 센서 메시지를 처리하고 결과를 되돌려 보낸다. |

**실습 점검 항목 / 확인할 점 / 결과 예시**

| 실습 점검 항목 | 확인할 점 | 결과 예시 |
|---|---|---|
| 사용 중인 Isaac Sim·ROS 2 버전에 맞는 `/cmd_vel` 연결 방법을 정리한다. | 토픽 형식, 선속도·각속도 축, 관절 이름, 단위를 확인한다. | 낮은 속도로 앞으로 가고 좌우로 회전한 뒤 0 속도 명령으로 멈춘다. |
| Action Graph의 각 노드 입력·출력 흐름을 정리하고 점검표를 작성한다. | 그래프가 tick부터 ROS2 구독, 바퀴 계산, 관절 제어 순서로 이어지는지 본다. | 토픽 미수신, 잘못된 관절명, 배열 길이 문제를 분리해 점검한다. |
| 한 가지 장면 생성 작업을 USD API와 고수준 API로 구현해 차이를 비교한다. | API 버전과 공식 문서 기준을 확인한다. | 같은 바닥과 동적 상자를 두 방법으로 만들고 물리 결과를 비교한다. |

오류 발생 시 현재 단계, OS·Isaac Sim·ROS 2 버전, 연결된 토픽 이름과 에러 메시지 전문을 기록하고 원인을 확인한다. 급격한 속도나 장시간 명령은 피하고, 정지 명령과 낮은 속도부터 검증한다.

## 10. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| Node와 Topic | 노드는 실행되는 프로그램이고 토픽은 메시지가 다니는 이름 있는 통로다. |
| Twist 명령과 측정 속도 | Twist는 목표 속도 명령이다. 실제 이동 속도는 물리와 제어 응답을 확인해야 한다. |
| SIL과 HIL | SIL은 가상 로봇과 개발 PC 소프트웨어, HIL은 실제 로봇 컴퓨터를 시뮬레이션에 포함한다. |
| OmniGraph와 ROS 2 | OmniGraph는 시뮬레이터 안의 시각적 실행 그래프, ROS 2는 여러 프로그램을 연결하는 통신·소프트웨어 체계다. |
| USD API와 Core API | USD API는 장면을 세부 제어하고, Core API는 자주 쓰는 작업을 더 간결하게 수행한다. |
| 시뮬레이터 성능과 Jetson 성능 | 개발 PC의 프레임 속도는 로봇 컴퓨터에서 AI가 제때 실행된다는 증거가 아니다. HIL에서 측정해야 한다. |
| HIL과 Sim-to-Real 완료 | HIL은 실제 컴퓨터를 넣은 시험이다. 실물 로봇과 환경에서의 검증까지 완료했다는 뜻은 아니다. |

## 11. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| ROS 2 Node | 로봇 기능 하나를 담당하는 실행 프로그램이다. |
| Topic | ROS 2 노드 사이에서 메시지를 주고받는 이름 있는 통로다. |
| Twist | 선속도와 각속도 명령을 담는 ROS 2 메시지다. |
| `/cmd_vel` | 로봇의 속도 명령을 전달할 때 흔히 쓰는 토픽 이름이다. |
| `/clock` | 시뮬레이션 시간을 ROS 2 노드에 전달하는 토픽이다. |
| OmniGraph Action Graph | 노드와 연결선으로 시뮬레이터 안의 동작 흐름을 구성한다. |
| Articulation Controller | 로봇 관절에 목표 위치·속도 등의 명령을 적용한다. |
| SIL | 소프트웨어를 가상 로봇과 시뮬레이션으로 시험한다. |
| HIL | 시뮬레이션에 실제 로봇 컴퓨터를 연결해 시험한다. |
| Jetson | 로봇 가까이에서 AI와 로봇 소프트웨어를 실행하는 소형 GPU 컴퓨터 계열이다. |
| USD API | USD 장면과 속성을 직접 조작하는 프로그래밍 인터페이스다. |
| Isaac Sim Core API | 시뮬레이션에서 자주 하는 작업을 간결하게 다루는 고수준 API다. |
| Sim-to-Real | 시뮬레이션과 실물의 차이를 확인하고 실제 시스템으로 옮기는 과정이다. |

### 스스로 점검하기

<details>
<summary>ROS 2 노드가 통신할 때 토픽이 하는 일은 무엇인가?</summary>

노드 사이 메시지가 오갈 통로의 이름을 제공한다. 송신과 수신 노드는 토픽 이름과 메시지 형식을 함께 맞춘다.

</details>

<details>
<summary>차동구동 로봇의 전진과 회전 명령에 주로 쓰이는 Twist 성분은 무엇인가?</summary>

전진·후진에는 `linear.x`, 수직축 회전에는 `angular.z`를 주로 사용한다. 실제 관절 동작은 로봇 모델과 제어기 설정에 달려 있다.

</details>

<details>
<summary>SIL에서 확인할 수 있지만 HIL에서 새로 드러날 수 있는 문제는 무엇인가?</summary>

실제 로봇 컴퓨터의 메모리·연산 속도·전력 한계와 네트워크 지연 같은 문제다.

</details>

<details>
<summary>시뮬레이션에서 잘 동작하면 실물에서도 검증된 것인가?</summary>

아니다. 시뮬레이션은 안전하고 반복적인 개발을 돕는다. 실제 물리·센서·통신 차이를 HIL 및 실물 시험으로 검증해야 한다.

</details>

<details>
<summary>왜 같은 ROS 2 명령을 시뮬레이션과 실물에 연결할 수 있는가?</summary>

노드 사이 메시지 통신 규약을 공유하기 때문이다. 다만 모델 치수, 좌표계, 제어기 제한, 안전장치는 시스템마다 별도로 확인해야 한다.

</details>

## 12. 다음 글

다음 글에서는 Isaac ROS 영상 분할을 ROS 2 개발 환경에서 실행하고, 녹화 영상과 Isaac Sim 카메라 영상을 이용해 소프트웨어를 시뮬레이션에서 시험한다. 오늘 다룬 SIL 구조가 카메라와 인식 모델까지 확장된다.

**NVIDIA DLI 로보틱스 연구노트 시리즈**

<details>
<summary>파트 1. 로봇 기초와 시뮬레이션 (1~5편) · 지금 읽는 글</summary>

1. [자율로봇의 기본 원리: 센서, 위치추정, 경로계획과 제어](https://www.sssrobotics.com/archive/autonomous-robotics-foundations/)
2. [Isaac Sim에서 첫 이동로봇 만들기: 물리, 관절, 센서와 ROS 2](https://www.sssrobotics.com/archive/isaac-sim-first-mobile-robot/)
3. [URDF 로봇 모델을 Isaac Sim에 불러오고 센서 연결하기](https://www.sssrobotics.com/archive/urdf-robot-import-sensors/)
4. [OpenUSD 로봇 에셋 구조와 로봇팔·그리퍼 조립](https://www.sssrobotics.com/archive/openusd-robot-asset-assembly/)
5. ROS 2 로봇 제어와 SIL·HIL: 시뮬레이션에서 실제 컴퓨터까지 (이 글)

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

- [NVIDIA DLI — Developing Robots With Software-in-the-Loop (SIL) in Isaac Sim](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/index.html)
- [NVIDIA DLI — Intelligent Robots](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/01-intelligent-robots.html)
- [NVIDIA DLI — Software-in-the-Loop (SIL)](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/02-software-in-the-loop-sil.html)
- [NVIDIA DLI — Using OmniGraph to Drive a Robot in Isaac Sim](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/03-using-omnigraph-to-drive-a-robot-in-isaac-sim.html)
- [NVIDIA DLI — Foundations of Isaac Sim Scripting With Python](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/developing-robots-with-sil-in-isaac-sim/04-foundations-of-isaac-sim-scripting-with-python.html)
- [NVIDIA DLI — Leveraging ROS 2 and Hardware-in-the-Loop in Isaac Sim](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/leveraging-ros-2-and-hil-in-isaac-sim/index.html)
- [NVIDIA DLI — Hardware-in-the-Loop Fundamentals](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/leveraging-ros-2-and-hil-in-isaac-sim/01-hardware-in-the-loop-hil-fundamentals.html)
- [NVIDIA DLI — NVIDIA Jetson Platform Overview](https://docs.nvidia.com/learning/physical-ai/getting-started-with-isaac-sim/latest/leveraging-ros-2-and-hil-in-isaac-sim/02-nvidia-jetson-platform-overview.html)
- [NVIDIA Isaac Sim documentation — ROS 2 tutorials](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/index.html)
