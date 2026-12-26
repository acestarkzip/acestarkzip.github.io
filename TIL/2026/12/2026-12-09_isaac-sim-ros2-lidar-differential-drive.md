<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7817daaa1c3769a37bce5 -->

# Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에서 연결하기

> - **날짜 :** 2026-12-09
> - **내용 :** Isaac Sim의 이동로봇이 LiDAR 데이터를 ROS 2로 보내고, ROS 2의 속도 명령을 받아 두 바퀴로 움직이는 흐름을 설명한다. 같은 장면에 로봇 두 대를 둘 때 이름공간으로 통신을 나누는 이유와 방법을 초보자 눈높이로 정리한다.

학습일: 2026-12-09

---

## 요약

- 시뮬레이터 안의 로봇이 ROS 2 프로그램과 대화하려면 두 방향의 통로가 필요하다. LiDAR 측정값은 Isaac Sim에서 ROS 2로 나가고, 속도 명령은 ROS 2에서 Isaac Sim으로 들어온다.
- 들어온 속도 명령(`Twist`)은 차동 구동 계산을 거쳐 왼쪽·오른쪽 바퀴의 회전 속도로 바뀐다.
- 같은 장면에 로봇이 두 대 있으면 토픽 이름이 겹쳐 한 명령에 두 로봇이 함께 움직일 수 있다. 로봇마다 이름 앞에 붙는 구분자(이름공간, namespace)를 주어 통신을 나눈다.
- 같은 연결 그래프를 마우스로 만들 수도 있고 Python 코드로 만들 수도 있다. 어느 방법이든 마지막에는 토픽과 로봇의 움직임으로 결과를 확인한다.

**English summary:** This note explains how a mobile robot in Isaac Sim exchanges data with ROS 2 in both directions: RTX LiDAR measurements are published to ROS 2, and `Twist` velocity commands from ROS 2 drive a differential-drive base. It then shows why two robots in one scene need separate ROS 2 namespaces, and compares building the same OmniGraph by hand and with the Python API.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

12일차까지는 로봇이 학습으로 행동을 얻는 방법과, 시뮬레이션과 현실의 차이를 줄이는 방법을 다뤘다. 13일차부터는 다시 이동로봇으로 돌아와, 시뮬레이터 속 로봇을 ROS 2 생태계에 연결한다. 2일차와 5일차에 한 대의 로봇으로 보았던 센서 출력과 속도 명령을, 이번에는 LiDAR와 두 대의 로봇으로 넓힌다.

1~2절에서 전체 데이터 흐름과 준비 상태를 보고, 3절에서 LiDAR 데이터가 나가는 길, 4절에서 속도 명령이 들어와 바퀴를 돌리는 길을 살핀다. 5~6절은 로봇 두 대의 통신을 나누는 방법, 7절은 같은 그래프를 Python으로 만드는 방법이다. 8절의 실습 로드맵으로 마무리하고, 이 기반은 14일차의 지도·자율주행(Nav2)으로 이어진다.

## 1. 시뮬레이터 로봇과 ROS 2는 두 방향으로 대화한다

로봇 소프트웨어는 보통 "센서를 읽고 → 판단하고 → 움직인다"를 반복한다. 시뮬레이터에서도 마찬가지다. 다른 점은 센서와 몸체가 Isaac Sim 안에 있고, 판단하는 프로그램은 ROS 2 쪽에 있다는 것이다. 그래서 두 세계 사이에 양방향 통로가 필요하다.

- **나가는 길:** 가상 LiDAR가 잰 주변 거리 정보를 ROS 2 토픽으로 보낸다(발행, publish).
- **들어오는 길:** ROS 2 프로그램이 정한 속도 명령을 Isaac Sim이 받아서(구독, subscribe) 바퀴를 돌린다.

이 통로를 놓아 주는 것이 Isaac Sim의 ROS 2 브리지(ROS 2 Bridge) 확장 기능이다. 그리고 "어떤 센서의 값을 어떤 토픽으로 보낼지", "어떤 토픽의 명령을 어떤 바퀴에 줄지"는 OmniGraph라는 노드 그래프로 연결한다. OmniGraph는 5일차에 본 것처럼 작은 기능 블록(노드)을 선으로 이어 동작 순서를 만드는 시각적 프로그램이다.

```mermaid
flowchart LR
    A["가상 LiDAR"] --> B["Isaac Sim OmniGraph"]
    B -->|"거리 데이터 발행"| C["ROS 2 프로그램·RViz2"]
    C -->|"속도 명령 Twist"| B
    B --> D["차동 구동 계산"]
    D --> E["왼쪽·오른쪽 바퀴"]
```

| 방향 | 오가는 데이터 | 하는 일 |
|---|---|---|
| Isaac Sim → ROS 2 | LiDAR 측정값 | 주변 장애물까지의 거리를 알려 준다. |
| ROS 2 → Isaac Sim | `Twist` 속도 명령 | 전진·후진·회전 목표를 전달한다. |
| Isaac Sim 내부 | 바퀴 목표 속도 | 몸체 속도 명령을 두 바퀴의 회전 속도로 바꾼다. |

이 연결이 없으면 시뮬레이터 로봇은 "보는 것"을 남에게 알려 주지 못하고, 밖에서 내린 명령도 듣지 못한다. 14일차의 자율주행 소프트웨어(Nav2)가 지도 위에서 길을 찾으려면, 바로 이 두 통로가 먼저 살아 있어야 한다.

## 2. 연결 전에 확인할 것: 브리지, 재생 상태, 같은 통신 그룹

연결이 안 될 때 가장 흔한 원인은 그래프가 아니라 준비 상태다. 시작 전에 다음 네 가지를 확인한다.

| 확인 항목 | 왜 필요한가 | 놓치면 생기는 일 |
|---|---|---|
| ROS 2 브리지 활성화 | Isaac Sim이 ROS 2 통신을 하게 하는 기능이다. | ROS 2 쪽에서 Isaac Sim이 보이지 않는다. |
| 시뮬레이션 재생(Play) | 그래프는 재생 중에 실행된다. | 토픽 이름은 있어도 데이터가 흐르지 않는다. |
| ROS 2 환경 설정(source) | 터미널이 ROS 2 명령과 메시지 정의를 알아야 한다. | `ros2` 명령이 없거나 메시지 형식을 모른다. |
| 같은 도메인 ID(`ROS_DOMAIN_ID`) | ROS 2는 같은 번호를 쓰는 프로그램끼리만 서로를 찾는다. | 양쪽이 정상인데도 서로 보이지 않는다. |

도메인 ID는 같은 와이파이를 쓰는 여러 팀이 각자 다른 무전 채널을 쓰는 것과 비슷하다. Isaac Sim의 ROS 2 그래프에도 이 번호를 정하는 노드(ROS2 Context)가 있으며, 기본값은 0이다. 터미널과 Isaac Sim의 번호가 다르면 서로를 찾지 못한다.

준비가 되었는지는 ROS 2 터미널에서 먼저 확인한다.

```bash
printenv ROS_DISTRO ROS_DOMAIN_ID
ros2 node list
ros2 topic list -t
```

여기서 토픽이 보인다는 것은 "통로가 있다"는 뜻일 뿐이다. 실제 데이터가 흐르는지는 3절의 방법으로 따로 확인한다.

## 3. LiDAR 데이터가 ROS 2로 나가는 길

### LiDAR는 레이저로 주변까지의 거리를 잰다

라이다(LiDAR)는 레이저를 쏘고 되돌아오는 시간으로 물체까지의 거리를 재는 센서다. 회전하면서 여러 방향을 재면 로봇 주변의 장애물 모양을 점들로 그릴 수 있다. Isaac Sim의 RTX LiDAR는 GPU 렌더링 기술로 이 레이저 측정을 흉내 내는 가상 센서다.

![왼쪽은 RViz2에 나타난 LiDAR 점, 오른쪽은 같은 순간의 Isaac Sim 장면이다.](https://www.sssrobotics.com/images/articles/isaac-sim-ros2-lidar-differential-drive/image-01-rviz.webp)

*왼쪽은 RViz2에 나타난 LiDAR 점, 오른쪽은 같은 순간의 Isaac Sim 장면이다.*

LiDAR 데이터는 쓰임에 따라 두 가지 모양으로 보낸다.

| 메시지 | 모양 | 주로 쓰는 곳 |
|---|---|---|
| `LaserScan` | 한 평면에서 각도별 거리 목록 | 2D 지도 작성, 평면 장애물 회피 |
| `PointCloud2` | 3차원 점들의 모음 | 3D 장애물 인식, 높이가 있는 물체 판단 |

### 센서 값이 토픽이 되기까지

센서가 있다고 바로 토픽이 생기지는 않는다. "센서가 본 장면을 계산하고 → ROS 2 메시지로 바꾸고 → 토픽으로 보내는" 연결이 필요하다. 공식 튜토리얼의 그래프는 다음 노드들로 이 과정을 만든다.

```mermaid
flowchart LR
    A["On Playback Tick<br/>재생 중 매 프레임 실행"] --> B["Isaac Create Render Product<br/>센서 시점의 계산 결과 만들기"]
    B --> C["ROS2 RTX Lidar Helper<br/>메시지로 바꿔 발행"]
    D["ROS2 Context<br/>도메인 ID"] --> C
    C --> E["/scan 또는 /point_cloud"]
```

공식 튜토리얼에서는 렌더 결과를 만드는 노드(Isaac Create Render Product)와 ROS2 RTX Lidar Helper를 센서마다 하나씩 두고, Helper의 종류를 laser_scan 또는 point_cloud로 정한다. 그 결과 LaserScan은 /scan, PointCloud2는 /point_cloud 토픽으로 나간다.

### 프레임 ID: 이 점들이 로봇의 어디에서 본 것인가

LiDAR 메시지에는 "이 측정이 어느 좌표 기준에서 나왔는가"를 적는 칸(프레임 ID, `frame_id`)이 있다. 이 값이 LiDAR가 실제로 달린 위치와 맞지 않으면, RViz2에서 장애물 점들이 엉뚱한 곳에 그려지거나 아예 보이지 않는다. 공식 튜토리얼도 Helper 노드의 frameId를 센서가 붙은 링크 이름으로 맞추고, RViz2의 기준 프레임(Fixed Frame)도 같은 이름으로 설정한다.

![측정한 거리는 같아도 기준 좌표를 잘못 적으면 점이 실제 벽에서 벗어난다.](https://www.sssrobotics.com/images/articles/isaac-sim-ros2-lidar-differential-drive/diagram-frame.svg)

*측정한 거리는 같아도 기준 좌표를 잘못 적으면 점이 실제 벽에서 벗어난다.*

### "보인다"와 "정확하다"는 다르다

토픽을 확인하는 명령은 각각 보는 것이 다르다.

```bash
ros2 topic info <lidar_topic> --verbose   # 보내는 쪽·받는 쪽 개수와 형식
ros2 topic hz <lidar_topic>               # 메시지가 몇 번씩 오는지(주기)
ros2 topic echo --once <lidar_topic>      # 실제 값 한 번 보기
```

`hz`는 메시지가 오는 빈도를 보여 줄 뿐, 거리가 정확한지는 알려 주지 않는다. RViz2에 점이 보이는 것도 "데이터가 흐른다"는 증거이지, 실제 LiDAR와 같은 정밀도·최대 거리를 낸다는 증거는 아니다. 가상 센서 성능과 실물 성능은 별도 검증이 필요하다.

## 4. 속도 명령이 바퀴를 돌리는 길

### Twist는 몸체에 주는 속도 목표다

ROS 2의 `Twist` 메시지는 "이 속도로 움직여라"라는 목표를 담는다. 바닥 위를 다니는 두 바퀴 로봇은 그중 두 값만 쓴다.

| 값 | 뜻 | 단위 |
|---|---|---|
| `linear.x` | 앞뒤로 가는 속도 | m/s |
| `angular.z` | 위에서 볼 때 제자리에서 도는 속도 | rad/s |

| `linear.x` | `angular.z` | 로봇 동작 |
|---|---|---|
| 양수 | 0 | 전진 |
| 음수 | 0 | 후진 |
| 0 | 양수 | 제자리에서 왼쪽으로 회전(ROS 좌표 기준) |
| 0 | 음수 | 제자리에서 오른쪽으로 회전 |
| 양수 | 0이 아님 | 곡선 주행 |

### 차동 구동: 두 바퀴 속도 차이로 방향을 바꾼다

자동차처럼 바퀴를 꺾는 장치가 없는 로봇은 왼쪽과 오른쪽 바퀴의 속도를 다르게 해서 방향을 바꾼다. 이것을 차동 구동(differential drive)이라고 한다. 두 바퀴가 같은 속도면 직진, 오른쪽 바퀴가 더 빠르면 왼쪽으로 돈다. 1일차에서 본 원리 그대로다.

그래서 시뮬레이터는 몸체 기준의 `Twist`를 받으면, 바퀴 반지름과 두 바퀴 사이 거리를 써서 각 바퀴의 회전 속도로 바꿔야 한다.

```mermaid
flowchart LR
    A["ROS2 Subscribe Twist<br/>/cmd_vel 받기"] --> B["Break 3-Vector<br/>x·z 값 꺼내기"]
    B --> C["Differential Controller<br/>바퀴 반지름·간격으로 계산"]
    C --> D["Articulation Controller<br/>바퀴 관절에 적용"]
    D --> E["로봇 이동"]
```

공식 TurtleBot 튜토리얼의 그래프도 재생 신호, ROS2 Context, /cmd_vel을 구독하는 ROS2 Subscribe Twist, 단위 변환, Break 3-Vector, Differential Controller, Articulation Controller로 이어진다. Differential Controller에는 바퀴 반지름, 바퀴 사이 거리, 최대 선속도와 최대 회전속도를 넣는다. 이 값들은 로봇마다 다르므로, 다른 로봇에 그래프를 옮길 때는 그 로봇의 실제 치수로 바꿔야 한다.

### 명령은 작게 보내고, 멈추는 것부터 확인한다

```bash
# 천천히 전진
ros2 topic pub --once /cmd_vel geometry_msgs/msg/Twist \
  '{linear: {x: 0.2}, angular: {z: 0.0}}'

# 정지
ros2 topic pub --once /cmd_vel geometry_msgs/msg/Twist \
  '{linear: {x: 0.0}, angular: {z: 0.0}}'
```

`Twist` 값은 "목표"이지 측정된 실제 속도가 아니다. 바퀴 미끄러짐, 속도 제한, 물리 설정에 따라 실제 움직임은 달라진다. 또 그래프 구성에 따라 한 번 받은 명령을 계속 유지할 수도 있으므로, 정지 명령(0 속도)이 제대로 먹히는지 먼저 확인한다. 회전 방향이 예상과 반대라면 명령 부호만 바꾸지 말고 바퀴 관절의 방향과 좌우 관절 순서를 먼저 점검한다.

## 5. 로봇이 두 대면 이름이 겹친다: 이름공간

### 이름이 겹치면 생기는 일

창고에 Carter 로봇 두 대를 두고 둘 다 `/cmd_vel`을 듣게 하면, 한 번의 전진 명령에 두 로봇이 함께 움직인다. LiDAR도 둘 다 `/scan`으로 보내면 어떤 점이 어느 로봇의 것인지 구분할 수 없다. 학교에 "철수"가 두 명이면 "1반 철수", "2반 철수"로 부르는 것처럼, 로봇마다 이름 앞에 구분자를 붙여야 한다. 이것이 ROS 2 이름공간(namespace)이다.

![토픽 이름을 로봇마다 나누면 한 대에만 명령을 보낼 수 있다.](https://www.sssrobotics.com/images/articles/isaac-sim-ros2-lidar-differential-drive/diagram-namespace.svg)

*토픽 이름을 로봇마다 나누면 한 대에만 명령을 보낼 수 있다.*

```txt
/robot1/cmd_vel     /robot2/cmd_vel
/robot1/scan        /robot2/scan
```

```mermaid
flowchart TB
    C1["명령: /robot1/cmd_vel"] --> R1["로봇 1 바퀴"]
    C2["명령: /robot2/cmd_vel"] --> R2["로봇 2 바퀴"]
    L1["로봇 1 LiDAR"] --> S1["/robot1/scan"]
    L2["로봇 2 LiDAR"] --> S2["/robot2/scan"]
```

![창고 장면에 지게차와 이동로봇들을 함께 둔 모습.](https://www.sssrobotics.com/images/articles/isaac-sim-ros2-lidar-differential-drive/image-02-ware.webp)

*창고 장면에 지게차와 이동로봇들을 함께 둔 모습.*

### Isaac Sim에서 이름공간을 주는 방법

Isaac Sim에서는 두 가지 방법이 있다.

1. **장면 계층에 이름공간 속성 붙이기:** 로봇의 최상위 프림(장면 요소)에 이름공간 속성(`isaac:namespace`)을 추가하면, 프림 계층 위에서부터 이 값들을 이어 붙여 각 발행 노드의 이름공간을 만든다. 로봇을 복제한 뒤 속성만 mock_robot_01로 바꾸면 /mock_robot_01/... 토픽이 생기는 식이다.
2. **노드마다 직접 지정하기:** 각 ROS OmniGraph 노드에는 nodeNamespace 입력 칸이 있어 원하는 이름을 직접 넣을 수 있다.

주의할 점은 노드 종류마다 이름공간이 정해지는 기준이 다르다는 것이다. 공식 문서에 따르면 카메라·LiDAR Helper 노드는 Helper 노드가 놓인 위치가 아니라 센서 프림의 위치로 이름공간이 정해진다. 그래서 그래프 노드에만 이름을 붙이고 센서 쪽을 놓치면, 토픽 이름이 생각과 다르게 나올 수 있다.

### 좌표 이름(TF 프레임)도 함께 나눠야 한다

토픽뿐 아니라 좌표 이름도 겹치면 안 된다. 두 로봇이 모두 `base_link`라는 좌표 이름을 쓰면, 자율주행 소프트웨어는 어느 로봇의 몸체 위치인지 헷갈린다. 로봇마다 구분되는 좌표 이름을 쓰는지 같이 확인한다. 좌표 이름에 접두어가 붙는 방식은 설정과 버전에 따라 다르므로, 실제 발행되는 `frame_id`와 TF 트리로 확인한다.

## 6. 두 대를 움직이기 전에 통신이 나뉘었는지 시험한다

두 로봇이 화면에서 함께 움직인다고 통신이 나뉜 것은 아니다. 한 대씩 따로 명령을 보내 봐야 확인할 수 있다.

```bash
ros2 topic list | sort
ros2 topic info /robot1/cmd_vel --verbose
ros2 topic info /robot2/cmd_vel --verbose
```

1. 로봇 1에만 작은 전진 명령을 보내고, 로봇 2가 가만히 있는지 본다.
2. 로봇 1에 정지 명령을 보낸다.
3. 같은 방법으로 로봇 2만 움직여 본다.
4. 두 LiDAR 토픽의 값이 서로 다른지(서로 다른 센서를 보고 있는지) 비교한다.

| 이상한 결과 | 먼저 볼 곳 |
|---|---|
| 한 명령에 두 로봇이 모두 움직인다 | 구독 노드의 이름공간, 토픽 이름 |
| 어느 로봇도 움직이지 않는다 | 브리지, 재생 상태, 토픽 이름·형식, 도메인 ID |
| LiDAR 토픽은 두 개인데 값이 같다 | 두 Helper가 서로 다른 센서를 가리키는지 |
| 좌표가 겹쳐 RViz2 표시가 이상하다 | 로봇별 `frame_id`와 TF 이름 |
| 명령을 멈춰도 계속 움직인다 | 명령 유지 방식, 정지 메시지 |

같은 도메인 ID를 쓰는 다른 프로그램이 같은 이름의 토픽을 보내고 있지 않은지도 확인한다. 다른 사람의 실험이 내 로봇을 움직일 수도 있다.

## 7. 같은 그래프를 마우스로도, Python으로도 만들 수 있다

지금까지의 그래프는 화면에서 노드를 끌어다 선으로 이어 만들 수 있다. 같은 구성을 Python 코드로 만들 수도 있다.

| 방법 | 좋은 점 | 아쉬운 점 |
|---|---|---|
| 화면에서 직접 연결 | 데이터 흐름이 눈에 보여 처음 배울 때 이해하기 쉽다. | 로봇이 늘어나면 같은 작업을 반복해야 한다. |
| Python으로 생성 | 로봇 열 대에도 같은 구성을 실수 없이 반복해 만든다. | 노드 종류와 속성 이름을 정확히 알아야 한다. |

Python에서는 OmniGraph의 편집 함수 하나에 "만들 노드 / 이을 선 / 넣을 값"을 묶어서 전달한다.

```python
# 구조만 보여 주는 예시: 실제 노드 종류와 속성 이름은 설치한 버전의 공식 예제로 확인
import omni.graph.core as og

keys = og.Controller.Keys
og.Controller.edit(
    {"graph_path": "/World/Robot1Graph", "evaluator_name": "execution"},
    {
        keys.CREATE_NODES: [...],  # 만들 노드 목록
        keys.CONNECT: [...],       # 노드 사이 연결
        keys.SET_VALUES: [...],    # 토픽 이름, 바퀴 치수 같은 값
    },
)
```

로봇 이름과 토픽 이름만 바꿔 이 함수를 두 번 부르면, 5절의 두 로봇 구성이 그대로 만들어진다. 다만 코드가 오류 없이 끝났다고 해서 그래프가 올바른 것은 아니다. 코드로 만든 뒤에도 6절과 같은 방법으로 토픽과 로봇의 움직임을 확인한다. Isaac Sim의 Python 모듈 경로와 노드 이름은 버전에 따라 바뀌므로, 예전 예제를 그대로 복사하지 않는다.

## 8. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["Isaac Sim·ROS 2 환경 확인"] --> B["공개 이동로봇 장면 열기"]
    B --> C["LiDAR 그래프 구성"]
    C --> D["RViz2로 LiDAR 확인"]
    D --> E["Twist 구독·차동 구동 그래프"]
    E --> F["저속 전진·회전·정지 시험"]
    F --> G["로봇 복제와 이름공간 지정"]
    G --> H["한 대씩 독립 반응 시험"]
    H --> I["Python으로 같은 그래프 생성"]
```

### 필요 환경

- OS·GPU: 설치하려는 Isaac Sim 버전의 공식 요구사항을 만족하는 Ubuntu PC와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1, ROS 2 Jazzy를 기준으로 했다.
- ROS 2: Isaac Sim의 ROS 2 브리지와 호환되는 배포판, RViz2.
- 로봇: Isaac Sim에 포함된 공개 이동로봇 에셋(Nova Carter 또는 공식 튜토리얼의 TurtleBot). 공식 튜토리얼은 메뉴(Tools > Robotics > ROS 2 OmniGraphs > RTX Lidar)로 LiDAR 그래프를 자동으로 만드는 방법도 안내한다.
- 메뉴 이름과 에셋 위치는 버전마다 다를 수 있으므로 공식 튜토리얼을 기준으로 한다.

| 순서 | 목적 | 핵심 명령·작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 통신 준비 확인 | `printenv ROS_DISTRO ROS_DOMAIN_ID`, `ros2 node list` | Isaac Sim 재생 후 ROS 2 쪽에서 노드·토픽이 보인다. |
| 2 | LiDAR 데이터 내보내기 | RTX LiDAR + Render Product + RTX Lidar Helper 그래프 | `ros2 topic hz`로 주기가 나오고 RViz2에 점이 보인다. |
| 3 | 속도 명령 받기 | Subscribe Twist → Differential Controller → Articulation Controller | 저속 전진·제자리 회전·정지 명령에 그대로 반응한다. |
| 4 | 로봇 두 대 나누기 | 로봇 복제, 이름공간 속성 지정 | `/robot1/...`, `/robot2/...` 토픽이 따로 생긴다. |
| 5 | 독립 반응 시험 | 한 대씩 `ros2 topic pub` | 명령을 받은 로봇만 움직인다. |
| 6 | 그래프 자동 생성 | `og.Controller.edit`으로 같은 구성 생성 | 손으로 만든 그래프와 같은 토픽·움직임이 나온다. |

⚠️ 그래프는 재생(Play) 중에만 실행된다. 토픽이 안 보이면 그래프보다 먼저 재생 상태와 도메인 ID를 확인한다.

⚠️ 공식 튜토리얼은 시뮬레이션이 실행 중일 때 창을 도킹하면 Isaac Sim이 멈출 수 있으니 먼저 일시정지하라고 경고한다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 내 Isaac Sim 버전에서 로봇 두 대의 LiDAR·속도 그래프를 Python으로 만드는 스크립트 | 노드 이름과 모듈 경로가 내 버전 공식 문서와 맞는지 | 실행 후 `/robot1/scan`, `/robot2/scan`, 두 개의 `cmd_vel`이 생긴다. |
| 두 로봇에 차례로 작은 명령을 보내고 위치 변화를 기록하는 점검 스크립트 | 정지 명령이 반드시 마지막에 가는지 | 로봇 1만 움직인 기록, 로봇 2만 움직인 기록이 따로 남는다. |
| 토픽 목록을 보고 이름공간이 빠진 토픽을 찾아 주는 점검표 | 센서 토픽과 TF까지 포함하는지 | 이름공간 없이 남은 토픽 목록이 나온다. |

막히면 AI에게 "지금 단계 + OS·Isaac Sim·ROS 2 버전 + `ros2 topic list` 결과 + 에러 메시지 전문"을 함께 주고 물어본다.

## 9. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 토픽이 보인다 vs 데이터가 흐른다 | 목록에 이름이 있어도 재생 중이 아니면 값이 오지 않는다. `hz`와 `echo`로 따로 확인한다. |
| `LaserScan` vs `PointCloud2` | 앞은 한 평면의 각도별 거리, 뒤는 3차원 점 모음이다. |
| `Twist` 명령 vs 실제 속도 | `Twist`는 목표값이다. 실제 움직임은 물리와 제어기에 따라 달라진다. |
| 이름공간 vs 도메인 ID | 이름공간은 같은 통신 그룹 안에서 이름을 나눈다. 도메인 ID는 통신 그룹 자체를 나눈다. |
| 토픽 이름공간 vs TF 프레임 이름 | 토픽 이름을 나눴어도 좌표 이름이 겹치면 위치 정보가 섞인다. |
| 그래프 노드 위치 vs 센서 위치 | LiDAR·카메라 Helper의 이름공간은 센서 프림 위치를 따른다. |
| 화면 연결 vs Python 생성 | 만드는 방법만 다르고, 결과를 확인하는 방법은 같다. |
| 시뮬레이션 통신 성공 vs 실물 검증 | 가상 데이터 경로가 동작한다는 뜻이다. 실제 센서 정확도와 주행 안전은 따로 검증한다. |

## 10. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| ROS 2 브리지 | Isaac Sim이 ROS 2 토픽을 보내고 받게 하는 확장 기능이다. |
| OmniGraph | 기능 블록(노드)을 선으로 이어 시뮬레이터 안 동작을 만드는 그래프다. |
| 도메인 ID | 같은 번호를 쓰는 ROS 2 프로그램끼리만 서로를 찾게 하는 통신 그룹 번호다. |
| RTX LiDAR | Isaac Sim이 GPU 렌더링으로 흉내 내는 가상 레이저 거리 센서다. |
| Render Product | 센서 시점에서 계산한 렌더링 결과로, 센서 데이터의 재료가 된다. |
| RTX Lidar Helper | LiDAR 결과를 ROS 2 메시지로 바꿔 발행하는 노드다. |
| `LaserScan` | 한 평면의 각도별 거리 목록을 담는 메시지다. |
| `PointCloud2` | 3차원 점들의 모음을 담는 메시지다. |
| 프레임 ID | 측정값이 어느 좌표 기준에서 나왔는지 적는 이름이다. |
| `Twist` | 선속도와 회전속도 목표를 담는 속도 명령 메시지다. |
| 차동 구동 | 좌우 바퀴의 속도 차이로 방향을 바꾸는 이동 방식이다. |
| Differential Controller | 몸체 속도 명령을 두 바퀴의 회전 속도로 바꾸는 노드다. |
| Articulation Controller | 계산된 목표값을 로봇 관절에 적용하는 노드다. |
| 이름공간(namespace) | 토픽 이름 앞에 붙여 로봇마다 통신을 구분하는 접두어다. |
| `og.Controller.edit` | Python으로 OmniGraph 노드를 만들고 연결하고 값을 넣는 함수다. |

### 스스로 점검하기

<details>
<summary>시뮬레이터 로봇과 ROS 2 사이에는 왜 두 방향의 통로가 필요한가?</summary>

센서 데이터는 Isaac Sim에서 ROS 2로 나가야 판단 프로그램이 주변을 알 수 있고, 판단 결과인 속도 명령은 ROS 2에서 Isaac Sim으로 들어와야 로봇이 움직인다.

</details>

<details>
<summary>`ros2 topic list`에 LiDAR 토픽이 보이면 LiDAR가 정상인가?</summary>

아니다. 통로가 있다는 뜻일 뿐이다. 재생 중에 `hz`로 메시지가 오는지, `echo`로 값이 있는지, RViz2에서 올바른 위치에 그려지는지를 따로 확인해야 한다.

</details>

<details>
<summary>RViz2에서 LiDAR 점이 보이지 않을 때 프레임 ID를 확인하는 이유는?</summary>

메시지의 `frame_id`와 RViz2의 기준 프레임이 맞지 않으면, 데이터가 와도 어느 좌표에 그려야 할지 몰라 보이지 않거나 엉뚱한 곳에 그려진다.

</details>

<details>
<summary>차동 구동 로봇이 `Twist`를 받아 움직이려면 어떤 계산이 필요한가?</summary>

몸체 기준의 전진 속도(`linear.x`)와 회전 속도(`angular.z`)를 바퀴 반지름과 두 바퀴 사이 거리로 계산해 왼쪽·오른쪽 바퀴의 회전 속도로 바꿔야 한다.

</details>

<details>
<summary>두 로봇이 같은 `/cmd_vel`을 쓰면 어떤 문제가 생기는가?</summary>

한 번의 명령에 두 로봇이 함께 움직여, 어느 로봇에 명령을 보냈는지 구분할 수 없다. 로봇마다 이름공간을 붙여 `/robot1/cmd_vel`, `/robot2/cmd_vel`처럼 나눈다.

</details>

<details>
<summary>이름공간과 도메인 ID는 어떻게 다른가?</summary>

도메인 ID는 서로를 찾을 수 있는 통신 그룹 자체를 나누고, 이름공간은 같은 그룹 안에서 토픽 이름을 구분한다. 두 로봇이 함께 자율주행하려면 같은 도메인 안에서 이름공간으로 나누는 것이 일반적이다.

</details>

<details>
<summary>Python으로 그래프를 만든 뒤에도 토픽과 움직임을 다시 확인해야 하는 이유는?</summary>

코드가 오류 없이 끝나도 노드 이름, 토픽 이름, 대상 로봇이 잘못 지정될 수 있다. 실제로 토픽이 생기고 명령을 받은 로봇만 움직이는지 확인해야 그래프가 맞다고 할 수 있다.

</details>

## 11. 다음 글

14일차에는 오늘 만든 LiDAR·속도 명령·이름공간 위에 창고 지도와 자율주행 소프트웨어(Nav2)를 얹는다. 두 Carter 로봇이 각자 목표 지점까지 길을 찾아가게 하고, 시뮬레이터를 ROS 2로 제어하며 도착 여부를 자동으로 시험한다.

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

13. Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에서 연결하기 (이 글)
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

- [NVIDIA Isaac Sim 5.1 — ROS 2 Tutorials](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/index.html)
- [NVIDIA Isaac Sim 5.1 — RTX Lidar Sensors](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_rtx_lidar.html)
- [NVIDIA Isaac Sim 5.1 — Driving TurtleBot using ROS 2 Messages](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_drive_turtlebot.html)
- [NVIDIA Isaac Sim 5.1 — Automatic ROS 2 Namespace Generation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_auto_namespace.html)
- [NVIDIA Isaac Sim 5.1 — Multiple Robot ROS2 Navigation](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/ros2_tutorials/tutorial_ros2_multi_navigation.html)
- [NVIDIA Isaac Sim 5.1 — OmniGraph via Python Scripting](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/omnigraph/omnigraph_scripting.html)
- [ROS 2 — geometry_msgs/Twist, sensor_msgs/LaserScan·PointCloud2 메시지 정의](https://docs.ros.org/en/jazzy/)
