<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7817daaa1c3769a37bce5 -->

# Isaac Sim·ROS 2·LiDAR·차동 구동: 두 로봇을 한 장면에 연결하기

> - **날짜 :** 2026-12-09
> - **내용 :** Nova Carter의 RTX LiDAR와 ROS 2 그래프를 연결하고 Twist 속도 명령으로 차동 구동을 확인한 뒤, 네임스페이스로 두 로봇의 토픽을 분리한다.

학습일: 2026-12-09

---

## 요약

- Isaac Sim의 ROS 2 Bridge와 OmniGraph로 Nova Carter의 센서·구동 정보를 ROS 2 그래프에 연결한다.
- RTX LiDAR의 센서 출력을 확인하고, `geometry_msgs/msg/Twist`의 선속도·각속도 명령을 차동 구동 로봇에 전달한다.
- 로봇 두 대를 한 장면에 놓을 때 네임스페이스를 사용해 토픽·프레임 이름이 겹치지 않도록 구성한다.
- 그래프를 OmniGraph에서 만든 방식과 Python `ogController`로 구성하는 방식을 비교한다.
- 여기서 확인하는 것은 시뮬레이터 내 ROS 2 데이터 경로다. 실제 센서 성능, Nav2 경로 계획, 안전 정지, 실물 주행은 별도 검증이 필요하다.

**English summary:** This note connects Nova Carter in Isaac Sim to ROS 2 using OmniGraph. It follows the DLI lab sequence: inspect an RTX LiDAR graph, subscribe to `Twist` commands for differential drive, isolate two robots with namespaces, and build the same graph with the Python `ogController` API. The scope is simulation integration, not a physical robot test.

*NVIDIA DLI 「Getting Started with Isaac ROS」 Day 13 자료(present_13-1~13-6)와 `build_carter_ros_graphs.py` 실습 파일을 대조해 재구성했다. 실행 결과를 새로 측정했다고 주장하지 않는다.*

## 이 글을 읽는 순서

DAY 12에서는 대상 모델을 측정하고 시뮬레이터와 정책의 차이를 다뤘다. 이번에는 시뮬레이터 로봇이 ROS 2 생태계와 데이터를 주고받도록 연결한다. 1~4절은 그래프와 LiDAR·속도 명령, 5~7절은 두 로봇의 토픽 분리, 8절은 Python으로 같은 구성을 만드는 방법이다. 마지막에는 Nav2로 넘어가기 전 점검 항목을 정리한다.

## 1. 오늘 만들 데이터 흐름

ROS 2 그래프는 노드와 토픽으로 이어지는 통신 관계다. Isaac Sim 안의 OmniGraph 노드가 ROS 2 Publisher나 Subscriber처럼 동작할 수 있다. LiDAR 센서 데이터는 ROS 2 쪽으로 나가고, 이동 속도 명령은 ROS 2에서 들어온다.

```mermaid
flowchart LR
    A[RTX LiDAR] --> B[Isaac Sim OmniGraph]
    B -->|센서 토픽 발행| C[ROS 2 도구·노드]
    C -->|Twist 구독| B
    B --> D[차동 구동기]
```

| 방향 | 데이터 | 역할 |
|---|---|---|
| Isaac Sim → ROS 2 | LiDAR 측정 토픽 | 주변 장애물 거리 정보를 전달 |
| ROS 2 → Isaac Sim | `Twist` 속도 명령 | 전진·후진·회전 목표를 전달 |
| Isaac Sim 내부 | 구동기 명령 | 선속도·각속도를 좌우 바퀴의 회전으로 변환 |

토픽이 목록에 보이는 것과 유효한 데이터가 흐르는 것은 다른 확인 단계다. publisher/subscriber 개수, 메시지 타입, 갱신 주기와 실제 값을 따로 확인한다.

## 2. 준비: ROS 2 Bridge와 시뮬레이션 상태

실습 자료는 Isaac Sim 안에 ROS 2 그래프를 만드는 DLI 과정을 전제로 한다. 우선 ROS 2 배포판·환경과 Isaac Sim의 ROS 2 Bridge 확장이 호환되는지 확인한다. DLI 실습 환경의 패키지 버전을 임의로 바꾸지 말고 제공된 환경 안내를 따른다.

ROS 2 터미널에서 다음 명령으로 통신 환경을 먼저 확인할 수 있다.

```bash
printenv ROS_DISTRO
ros2 node list
ros2 topic list -t
```

시뮬레이션이 정지해 있거나 ROS 2 Bridge가 로드되지 않았다면 그래프가 ROS 2 쪽에 보이지 않을 수 있다. 시작 전에 Bridge 활성화, ROS 환경 설정, `ROS_DOMAIN_ID`, 시뮬레이션 재생 상태를 확인한다. 노트북과 컨테이너를 함께 쓸 때에는 DDS discovery와 네트워크 정책도 영향을 준다.

## 3. Nova Carter와 RTX LiDAR 그래프를 읽는다

DLI Day 13의 두 번째 실습은 Nova Carter의 RTX LiDAR 그래프를 구성하고 출력 경로를 확인한다. 그래프에서 센서 원시 출력이 ROS 2 publisher로 전달되려면 센서 prim, 렌더링 업데이트, 메시지 변환, topic publisher 사이의 연결이 맞아야 한다.

| 그래프 요소 | 확인 질문 |
|---|---|
| RTX LiDAR prim | 장면에서 의도한 Carter에 붙어 있는가? |
| 센서 업데이트 | 시뮬레이션 재생 중 데이터가 갱신되는가? |
| ROS 2 publisher | 토픽 이름과 메시지 형식이 맞는가? |
| 프레임 정보 | header의 frame ID가 장착 위치·좌표계와 맞는가? |
| 시각화 설정 | 제공 RViz 설정에서 센서 데이터가 보이는가? |

토픽명은 실습 그래프에서 설정한 실제 이름을 사용해야 한다. 설치 버전이나 수정된 그래프에서 이름이 다를 수 있으므로 아래의 `<lidar_topic>`을 확인한 토픽명으로 바꾼다.

```bash
ros2 topic list -t
ros2 topic info <lidar_topic> --verbose
ros2 topic hz <lidar_topic>
ros2 topic echo --once <lidar_topic>
```

`hz`는 표본 주기를 관찰하는 도구이지 LiDAR 정확도 측정기가 아니다. RViz에서 포인트가 보인다고 해서 거리 정밀도·반사율 조건·최대 유효거리가 실물과 같다는 뜻도 아니다. 좌표축 방향과 frame ID를 확인해 엉뚱한 위치에 표시되지 않는지 본다.

## 4. Twist 구독과 차동 구동

세 번째 실습은 ROS 2가 발행한 `Twist`를 Isaac Sim이 구독해 Carter의 차동 구동을 움직이는 흐름을 만든다. `Twist`는 선속도 벡터와 각속도 벡터를 갖는 메시지다. 평면 이동 로봇은 주로 전진 속도 `linear.x`와 수직축 회전 속도 `angular.z`를 사용한다.

```text
linear.x   전후 방향 속도 (m/s)
angular.z  수직축 회전 속도 (rad/s)
```

ROS 2에서 보내는 예시:

```bash
ros2 topic pub --once /cmd_vel geometry_msgs/msg/Twist \
  '{linear: {x: 0.2}, angular: {z: 0.0}}'
```

```bash
ros2 topic pub --once /cmd_vel geometry_msgs/msg/Twist \
  '{linear: {x: 0.0}, angular: {z: 0.4}}'
```

이 예시는 메시지 형태를 보여준다. 실제 구독 토픽이 `/cmd_vel`인지, 실습 그래프가 한 번의 명령을 유지하는지 일정 주기로 받아야 하는지, Carter의 구동기 제한값이 무엇인지는 현재 그래프와 설정에서 확인한다. 멈추려면 0 속도 메시지를 보내고, 한 번의 테스트에서 작은 명령만 사용한다.

| 선속도 x | 각속도 z | 이상적인 평면 동작 |
|---:|---:|---|
| 양수 | 0 | 전진 |
| 음수 | 0 | 후진 |
| 0 | 양수 | 제자리 회전 방향 중 하나 |
| 0 | 음수 | 반대 방향 제자리 회전 |
| 양수 | 0이 아님 | 곡선 주행 |

좌회전의 부호는 ROS 좌표계와 구동기 구현이 일치하는지 확인해야 한다. 회전 방향이 예상과 다르면 메시지 부호만 바꾸기 전에 base frame, wheel joint 부호, 차동 구동 노드 설정을 차례로 점검한다.

## 5. 로봇 두 대는 이름공간으로 구분한다

두 로봇이 같은 `/cmd_vel`을 구독하면 한 명령이 둘 모두를 움직일 수 있다. 두 로봇이 `/scan`이나 TF frame 이름까지 공유하면 어떤 센서·변환이 어느 로봇의 것인지 식별하기 어려워진다. ROS 2 namespace는 토픽 경로 앞에 로봇별 접두 경로를 둔다.

```text
/robot1/cmd_vel
/robot1/scan
/robot2/cmd_vel
/robot2/scan
```

네임스페이스는 노드 이름을 붙이는 것만으로 끝나지 않는다. 그래프 내부에서 publisher와 subscriber 양쪽의 경로가 일치해야 한다. 실습은 창고 장면에 Carter 두 대를 두고 각 그래프가 올바른 로봇의 센서와 구동기를 참조하는지 확인한다.

| 점검 항목 | Robot 1 | Robot 2 |
|---|---|---|
| 로봇 prim 경로 | 고유 경로 | 고유 경로 |
| 명령 토픽 | `/robot1/cmd_vel` | `/robot2/cmd_vel` |
| 센서 토픽 | `/robot1/...` | `/robot2/...` |
| TF frame | 고유하고 일관된 prefix | 고유하고 일관된 prefix |
| 독립 반응 | robot1 명령만 전달 | robot2 명령만 전달 |

한 대씩 작은 속도 명령을 보내고 다른 로봇이 움직이지 않는지 확인한다. 두 로봇이 동시에 켜졌다는 사실만으로 namespace 격리가 검증되지는 않는다.

## 6. 두 대를 실행하기 전 토픽 격리 점검

아래 명령의 토픽명은 구성 결과로 바꿔 실행한다.

```bash
ros2 topic list | sort
ros2 topic info /robot1/cmd_vel --verbose
ros2 topic info /robot2/cmd_vel --verbose
```

먼저 Robot 1에만 작은 전진 명령을 주고 두 로봇의 pose를 비교한다. 정지 메시지를 보낸 다음 Robot 2에 명령을 보낸다. 이 순서를 지키면 공유 토픽이나 잘못된 prim target을 더 쉽게 발견할 수 있다. 도메인이 같은 다른 실행 세션이 토픽을 발행 중이지 않은지도 확인한다.

| 관찰 결과 | 우선 확인할 곳 |
|---|---|
| 두 로봇 모두 반응 | subscriber의 namespace, topic remapping |
| 한 로봇도 반응 없음 | Bridge, playback, topic type/name, graph execution |
| 센서 토픽은 두 개지만 값이 같음 | 서로 다른 sensor prim을 가리키는지 |
| TF 프레임이 겹침 | frame ID와 로봇별 prefix |
| 명령을 보낸 뒤에도 움직임 지속 | 명령 유지 방식과 0 속도 정지 메시지 |

## 7. OmniGraph 편집과 Python API는 같은 결과를 만드는 두 방법

DAY 13의 다섯 번째 자료는 OmniGraph에서 만든 구성을 Python `ogController`로 만든다. GUI 방식은 노드와 연결을 눈으로 확인하기 쉽다. Python 방식은 그래프를 반복 생성하거나 같은 구성을 여러 로봇에 적용할 때 유용하다.

```python
# 개념 흐름 예시: 실제 노드 타입·속성명은 제공된 실습 스크립트를 기준으로 확인
og.Controller.edit(
    graph_path,
    {
        "CREATE_NODES": node_specs,
        "CONNECT": connection_specs,
        "SET_VALUES": value_specs,
    },
)
```

위 코드는 API 구조를 설명하는 의사 코드이며 실행 가능한 완성 스크립트가 아니다. DLI 제공 `build_carter_ros_graphs.py`에서 해당 Isaac Sim 버전의 노드 타입, 속성 이름과 graph path를 확인한다. API는 버전 변화에 민감하므로 임의로 복사해 동작을 가정하지 않는다.

Python으로 그래프를 생성한 뒤에도 결과 검증은 동일하다. 노드 생성 여부, 연결선, 토픽 목록, 메시지 수신, 독립적인 로봇 움직임을 확인한다. 그래프 자동화는 데이터 흐름 검증을 대신하지 않는다.

## 8. 복습과 다음 단계

| 단계 | 성공 기준 |
|---|---|
| Bridge | ROS 2에서 Isaac Sim graph node를 발견 |
| LiDAR | 센서 메시지가 발행되고 frame ID가 확인됨 |
| 구동 | 작은 Twist 명령에 해당 로봇만 반응 |
| 두 대 | namespace와 센서 경로를 각각 분리 |
| 자동 구성 | Python 스크립트가 같은 graph 구성을 생성 |

이 구조가 준비되면 다음 DAY 14에서 지도, Nav2, ROS 2 Simulation Interfaces, SIL 자동 시험을 이어간다. 지금 단계에서 확인한 건 명령과 센서 연결 기반이며 경로계획이나 장애물 회피는 아직 다루지 않았다.

## 9. 헷갈리기 쉬운 점

| 오해 | 정확한 구분 |
|---|---|
| `/scan` 토픽이 보이면 LiDAR가 정확하다 | 토픽 존재·주기·값·좌표계는 각각 별도 확인이다. |
| Twist 메시지를 보내면 로봇은 언제나 멈춘다 | 실습 구독/유지 구현에 따라 주기적 publish와 명시적 정지가 필요할 수 있다. |
| namespace를 지정하면 모든 이름이 자동 분리된다 | graph 안의 토픽과 TF frame, 대상 prim을 함께 확인한다. |
| 두 대가 화면에서 움직이면 서로 독립이다 | 한 대씩 명령을 분리해 독립 반응을 시험해야 한다. |
| 시뮬레이션 ROS 그래프가 작동하니 실물도 검증됐다 | 하드웨어 통신·센서 보정·안전 검증은 범위 밖이다. |

## 10. 핵심 정리

1. ROS 2 Bridge는 Isaac Sim의 센서와 제어 그래프를 ROS 2 토픽에 연결한다.
2. RTX LiDAR 출력은 메시지 형식, frame ID, 주기와 실제 값까지 확인한다.
3. `Twist`의 `linear.x`와 `angular.z`는 평면 차동 구동의 대표 입력이다.
4. 다중 로봇에서는 명령·센서 토픽과 TF frame을 namespace 규칙으로 분리한다.
5. OmniGraph와 Python `ogController`는 그래프를 만드는 다른 방법이며, 생성 후 검증 절차는 같다.

## 11. 스스로 점검하기

1. `ros2 topic list`에서 이름과 타입을 확인하는 것과 `topic echo`로 값을 보는 것은 어떻게 다른가?
2. `Twist` 중 Carter의 전후 이동과 회전에 주로 쓰는 필드는 무엇인가?
3. 두 로봇이 `/cmd_vel`을 공유하면 어떤 문제가 생길 수 있는가?
4. namespace가 붙어도 frame ID와 센서 prim을 확인해야 하는 이유는 무엇인가?
5. Python으로 그래프를 생성한 후에도 ROS 2 쪽에서 재검증해야 하는 이유는 무엇인가?

<details><summary>답안 확인</summary>

1. 목록은 발견된 토픽과 타입을 보여 주고, echo는 실제 발행된 메시지 내용을 보여 준다.
2. 평면 차동 구동에서는 보통 `linear.x`와 `angular.z`를 쓴다.
3. 의도치 않은 동시 이동, 명령 출처 혼선이 생긴다.
4. namespace가 잘못 연결되거나 frame이 충돌하면 다른 로봇의 센서/TF로 해석할 수 있다.
5. 코드가 만든 그래프가 실제 토픽을 발행·구독하고 기대한 로봇에 연결됐는지 확인해야 한다.

</details>

## 12. 시리즈 바로가기

DAY 14에서는 창고 지도를 준비하고 두 Carter 로봇에 Nav2를 연결한다. ROS 2 Simulation Interfaces로 시뮬레이터를 제어하고 SIL 자동 시험으로 목표 지점 도달 여부를 점검한다.

[← 12일차: 시스템 식별과 Sim-to-Real](https://www.sssrobotics.com/archive/reality-gap-system-identification-sim-to-real/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [14일차: Nav2 다중 로봇 주행과 자동 검증](https://www.sssrobotics.com/archive/nav2-multi-robot-automated-validation/)

## References

- NVIDIA DLI, *Getting Started with Isaac ROS*, Day 13, `present_13-1`~`present_13-6` (사용자 제공 ZIP)
- NVIDIA DLI 실습 파일, `build_carter_ros_graphs.py`, `nova_carter_sensors.rviz` (사용자 제공 ZIP)
- ROS 2 `geometry_msgs/msg/Twist`, `sensor_msgs` 메시지 정의
- Isaac Sim ROS 2 Bridge와 OmniGraph 공식 문서 (설치 버전에 맞는 문서 확인 권장)
