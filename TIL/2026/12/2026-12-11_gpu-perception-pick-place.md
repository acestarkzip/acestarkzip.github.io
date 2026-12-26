<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df781d0851ce4ec4dcbe5c3 -->

# GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지

> - **날짜 :** 2026-12-11
> - **내용 :** 로봇팔이 물체를 집어 옮기는 Pick & Place가 인식, 좌표 변환, 잡는 자세, 동작 계획, 실행의 연결이라는 점을 설명한다. GPU로 물체 검출을 빠르게 하는 이유, Grasp Editor로 잡는 자세를 정하는 방법, cuMotion으로 충돌 없는 팔 동작을 계획하는 흐름을 초보자 눈높이로 정리한다.

학습일: 2026-12-11

---

## 요약

- 물체를 집어 옮기는 일(Pick & Place)은 "보고 → 어디 있는지 알고 → 어떻게 잡을지 정하고 → 부딪히지 않게 팔을 움직이고 → 잡고 옮기는" 여러 단계의 연결이다. 한 단계라도 틀리면 전체가 실패한다.
- 카메라 영상에서 물체를 찾는 검출 모델은 계산량이 많아 GPU로 빠르게 처리한다. 다만 GPU를 쓴다고 작업 전체가 빨라지는 것은 아니며, 속도는 같은 조건에서 비교해야 한다.
- 물체를 찾는 일과 그 물체를 어떻게 잡을지 정하는 일은 다르다. 잡는 자세는 Grasp Editor 같은 도구로 미리 정하고 확인한다.
- cuMotion은 GPU로 로봇팔의 충돌 없는 동작을 계산한다. 동작 계획이 성공해도 물체를 실제로 잡았는지는 따로 확인해야 한다.

**English summary:** This note breaks Pick and Place into perception, coordinate transforms, grasp selection, motion planning, and execution. It explains why object detection such as RT-DETR is accelerated on the GPU and how to compare CPU and GPU speed fairly, how the Isaac Sim Grasp Editor defines grasp poses, and how cuMotion plans collision-free arm motions, while keeping each stage's success criteria separate.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

13·14일차에는 이동로봇이 LiDAR로 주변을 보고 Nav2로 목표까지 가게 했다. 15일차부터는 로봇팔로 넘어가, 카메라로 물체를 알아보고 팔로 집어 옮기는 조작(manipulation)을 다룬다.

1절에서 Pick & Place 전체 흐름을 보고, 2~3절에서 GPU로 물체를 찾는 인식과 속도 비교 방법을 살핀다. 4~5절은 잡는 자세와 좌표 변환, 6~7절은 팔 동작 계획과 단계별 실행이다. 8절에서 문제가 생겼을 때 어디부터 볼지 정리하고, 9절의 실습 로드맵으로 마무리한다.

## 1. Pick & Place는 여러 문제를 차례로 풀어야 한다

사람은 컵을 보고 손을 뻗어 잡는 일을 아무 생각 없이 한다. 로봇은 이 과정을 단계마다 따로 계산해야 한다.

```mermaid
flowchart LR
    A["카메라 영상"] --> B["물체 검출"]
    B --> C["물체 위치·방향 추정"]
    C --> D["잡는 자세 선택"]
    D --> E["팔 동작 계획"]
    E --> F["잡기·옮기기·놓기"]
```

| 단계 | 하는 일 | 성공 기준 |
|---|---|---|
| 물체 검출 | 영상에서 물체가 무엇이고 어디쯤 보이는지 찾는다. | 원하는 물체를 맞게 찾았는가 |
| 위치·방향 추정 | 그 물체가 3차원 공간 어디에 어떤 방향으로 있는지 계산한다. | 실제 위치와 오차가 작은가 |
| 잡는 자세 선택 | 그리퍼가 물체를 어느 방향에서 어떻게 잡을지 정한다. | 미끄러지지 않고 잡을 수 있는가 |
| 팔 동작 계획 | 지금 자세에서 잡는 자세까지 부딪히지 않는 경로를 계산한다. | 충돌 없이 도달 가능한가 |
| 실행 | 팔을 움직이고 그리퍼를 닫아 옮긴 뒤 놓는다. | 물체가 목표 위치에 놓였는가 |

각 단계는 성공 기준이 다르다. "Pick & Place 성공률 80%"처럼 하나의 숫자로만 기록하면, 실패했을 때 어느 단계가 문제였는지 알 수 없다. 단계마다 결과를 따로 기록한다.

## 2. 물체를 찾는 인식을 GPU로 빠르게 한다

### 물체 검출이란

물체 검출(object detection)은 영상에서 물체의 종류와 위치를 찾아, 물체를 둘러싼 네모 상자(경계 상자, bounding box)로 표시하는 일이다. 6일차의 영상 분할이 "픽셀마다 무엇인지"를 칠했다면, 검출은 "무엇이 어디쯤 있는지"를 상자로 알려 준다.

![카메라로 본 작업대. 로봇팔이 집을 물건들과 담을 바구니가 보인다.](https://www.sssrobotics.com/images/articles/gpu-perception-pick-place/image-01-table.webp)

*카메라로 본 작업대. 로봇팔이 집을 물건들과 담을 바구니가 보인다.*

### RT-DETR

RT-DETR(Real-Time Detection Transformer)은 실시간 처리를 목표로 만든 검출 모델이다. Isaac ROS 문서는 RT-DETR을 검출 품질과 속도가 모두 뛰어난 모델로 소개하고, 이를 ROS 2에서 쓰는 패키지(isaac_ros_rtdetr)를 제공한다. NVIDIA는 Omniverse로 만든 합성 데이터로만 학습한 SyntheticaDETR 모델도 함께 제공한다. 7일차에 본 합성 데이터 학습이 실제 제품에 쓰인 예다.

### GPU가 빠른 이유와 한계

신경망 계산은 같은 종류의 곱셈·덧셈을 아주 많이 반복한다. GPU는 이런 계산을 수천 개씩 동시에 처리하도록 만들어져 있어 CPU보다 훨씬 빠르다. 하지만 작업 전체 시간은 신경망 계산만으로 정해지지 않는다.

| 구간 | 들어가는 것 → 나오는 것 | 시간을 잡아먹는 요인 |
|---|---|---|
| 카메라 | 장면 → 영상 프레임 | 해상도, 렌더링 |
| 전처리 | 영상 → 모델 입력 크기 | 크기 변환, 메모리 복사 |
| 추론 | 입력 → 검출 결과 | 모델 크기, GPU 성능 |
| 메시지 전송 | 결과 → 다른 ROS 2 노드 | 데이터 형식 변환, 통신 |
| 동작 계획·실행 | 목표 → 팔 움직임 | 계획 계산, 팔 이동 시간 |

추론만 10배 빨라져도, 팔이 움직이는 데 몇 초 걸린다면 전체 작업 시간은 크게 줄지 않는다. 어느 구간이 오래 걸리는지 먼저 재는 것이 중요하다.

## 3. CPU와 GPU 속도는 같은 조건에서 비교한다

### 공정한 비교를 위한 조건

수업 실습은 같은 RT-DETR 모델을 CPU와 GPU에서 각각 실행해 비교한다. 이런 비교가 의미 있으려면 조건이 같아야 한다.

| 맞춰야 할 조건 | 이유 |
|---|---|
| 같은 모델 파일 | 모델이 다르면 계산량이 다르다. |
| 같은 이미지와 입력 크기 | 큰 이미지는 계산이 더 많다. |
| 준비 시간 제외(warm-up) | 처음 몇 번은 초기화 때문에 느리다. |
| 같은 신뢰도 기준 | 기준이 다르면 검출 결과 개수가 달라진다. |
| 실제로 쓴 장치 확인 | GPU를 쓰라고 했는데 CPU로 돌고 있을 수 있다. |

### 지연 시간과 처리량은 다르다

| 지표 | 뜻 | 중요한 상황 |
|---|---|---|
| 지연 시간(latency) | 영상 한 장이 들어와 결과가 나오기까지 걸린 시간 | 움직이는 물체를 바로 잡아야 할 때 |
| 처리량(throughput) | 1초에 처리하는 영상 수(FPS) | 영상이 끊임없이 들어올 때 |

여러 장을 한꺼번에 처리하면 처리량은 오르지만, 한 장의 결과가 나오기까지는 더 기다려야 할 수 있다. 그래서 두 값을 따로 기록한다.

### GPU가 오히려 느릴 때

이미지가 아주 작거나 한 장만 처리하면, GPU로 데이터를 보내고 받아오는 시간이 계산 이득보다 커서 CPU가 더 빠를 수도 있다. 또 측정 숫자는 그 장비와 조건에서 나온 값이므로 다른 노트북이나 로봇 컴퓨터에 그대로 적용하지 않는다.

## 4. 잡는 자세는 따로 정한다: Grasp Editor

### 찾는 것과 잡는 것은 다르다

검출 모델은 "머그컵이 이 상자 안에 있다"까지만 알려 준다. 머그컵을 손잡이로 잡을지 몸통을 감싸 잡을지, 위에서 내려올지 옆에서 다가갈지는 알려 주지 않는다. 이것은 물체 모양과 그리퍼 모양을 함께 보고 정해야 한다. 이렇게 정한 그리퍼의 위치·방향·손가락 벌림을 잡는 자세(grasp)라고 한다.

### Grasp Editor가 하는 일

Isaac Sim의 Grasp Editor는 특정 그리퍼와 특정 물체 한 쌍에 대해 잡는 자세를 손으로 만들고 시뮬레이션으로 시험하는 도구다. 공식 문서에 따르면 Tools > Robotics > Grasp Editor에서 열 수 있고, 결과는 isaac_grasp 형식의 YAML 파일로 저장되어 동작 생성 알고리즘에서 불러 쓸 수 있다.

```mermaid
flowchart LR
    A["그리퍼·물체 선택"] --> B["잡는 위치·방향 조정"]
    B --> C["시뮬레이션으로 잡아 보기"]
    C --> D["잡는 자세 파일 저장"]
    D --> E["동작 계획에서 사용"]
```

### 좋은 잡는 자세의 조건

| 조건 | 확인 방법 |
|---|---|
| 그리퍼가 물체에 닿기 전에 다른 곳과 부딪히지 않는다. | 접근 경로의 충돌 확인 |
| 손가락이 닫혔을 때 물체를 안정적으로 감싼다. | 시뮬레이션으로 닫아 보기 |
| 들어 올려도 미끄러지지 않는다. | 들어 올린 뒤 물체가 따라오는지 |
| 로봇팔이 그 자세에 실제로 도달할 수 있다. | 관절 범위 안에서 계획이 되는지 |

⚠️ 물체의 충돌 형상이 실제 모양과 다르면(4일차의 시각 메시와 충돌 형상 차이) 시뮬레이션에서는 잡히는데 실제로는 미끄러질 수 있다. 공식 문서도 잘못된 충돌 형상을 고치는 것은 이 도구의 범위 밖이라고 밝힌다.

![잡는 높이만 바꾼 시험. 왼쪽부터 Z 0.70, 0.72, 0.74는 상자가 따라왔고, 0.80은 놓쳤다.](https://www.sssrobotics.com/images/articles/gpu-perception-pick-place/image-02-grasp.webp)

*잡는 높이만 바꾼 시험. 왼쪽부터 Z 0.70, 0.72, 0.74는 상자가 따라왔고, 0.80은 놓쳤다.*

## 5. 카메라가 본 위치를 로봇 기준으로 바꾼다

### 좌표 변환이 필요한 이유

카메라는 "내 렌즈 기준으로 앞으로 0.5m, 오른쪽으로 0.1m에 물체가 있다"고 알려 준다. 하지만 로봇팔은 "내 받침대 기준으로 어디로 손을 뻗어야 하나"를 알아야 한다. 카메라 기준 위치를 로봇 기준 위치로 바꾸는 계산이 좌표 변환이다.

```text
세계 기준 → 로봇 받침대 → (팔 장착부) → 카메라 → 물체
```

카메라가 작업대에 고정되어 있으면 이 사슬이 일정하지만, 손목에 달려 있으면 팔이 움직일 때마다 바뀐다. 그래서 변환에는 시간 정보도 함께 들어간다.

### 자주 틀리는 곳

| 실수 | 결과 |
|---|---|
| 변환 하나를 빠뜨림 | 팔이 엉뚱한 방향으로 간다. |
| 같은 변환을 두 번 적용함 | 목표가 두 배로 밀린다. |
| 단위 혼동(mm와 m) | 1000배 차이 나는 곳으로 간다. |
| 오래된 시간의 변환 사용 | 움직이는 카메라에서 위치가 어긋난다. |

또 2D 경계 상자만으로는 물체까지의 거리(깊이)를 정확히 알 수 없다. 깊이 카메라나 물체 자세 추정이 추가로 필요하다. 2D 상자를 3D 잡는 위치로 바로 쓰면 안 된다.

## 6. 팔이 부딪히지 않게 움직이는 길: cuMotion

### 동작 계획이란

로봇팔을 지금 자세에서 잡는 자세로 옮길 때, 관절을 아무렇게나 돌리면 팔이 작업대나 선반, 자기 몸에 부딪힐 수 있다. 동작 계획(motion planning)은 부딪히지 않으면서 관절 한계 안에서 목표에 도달하는 관절 움직임의 순서(궤적, trajectory)를 계산하는 일이다.

![손끝을 곧장 보내면 장애물에 부딪히고, 계획한 경로는 위로 돌아간다.](https://www.sssrobotics.com/images/articles/gpu-perception-pick-place/diagram-plan.svg)

*손끝을 곧장 보내면 장애물에 부딪히고, 계획한 경로는 위로 돌아간다.*

### cuMotion

cuMotion은 NVIDIA의 GPU 가속 동작 계획 기술이다. Isaac ROS 문서에 따르면 cuMotion의 계획 기능은 MoveIt 2의 플러그인으로 제공된다. MoveIt 2는 ROS 2에서 로봇팔 동작 계획에 널리 쓰는 도구 모음이므로, 기존 MoveIt 2 흐름은 유지하면서 계획 계산만 GPU로 바꿔 쓸 수 있다.

| 계획에 들어가는 것 | 뜻 |
|---|---|
| 현재 관절 상태 | 팔이 지금 어떤 자세인지 |
| 목표 손끝 자세 | 잡는 자세 또는 놓는 위치 |
| 장애물 장면 | 작업대·선반·다른 물체의 충돌 형상 |
| 관절 한계 | 관절이 돌 수 있는 각도와 속도 범위 |
| 계획 설정 | 허용 오차, 제한 시간, 재시도 횟수 |

### 계획 성공은 잡기 성공이 아니다

동작 계획이 성공했다는 것은 "부딪히지 않는 길이 있다"는 뜻이다. 그리퍼가 물체에 제대로 닿았는지, 닫혔을 때 물체가 손에 들렸는지, 옮기는 동안 떨어지지 않았는지는 별개다. 계획 결과와 실제 잡기 결과를 따로 기록한다.

## 7. Pick & Place를 단계로 나눠 실행한다

한 번에 "집어서 옮겨라"를 실행하기보다, 동작을 작은 단계로 나눠 각각 확인한다.

![위로 접근한 뒤 내려가고, 잡고, 들어 올리고, 옮겨서 놓는다.](https://www.sssrobotics.com/images/articles/gpu-perception-pick-place/diagram-pick.svg)

*위로 접근한 뒤 내려가고, 잡고, 들어 올리고, 옮겨서 놓는다.*

```mermaid
flowchart TD
    A["물체 검출·위치 확인"] --> B["잡는 자세 위쪽으로 접근"]
    B --> C["천천히 내려가기"]
    C --> D["그리퍼 닫기"]
    D --> E["들어 올리기"]
    E --> F["놓을 위치로 이동"]
    F --> G["그리퍼 열기·후퇴"]
```

| 단계 | 확인할 것 |
|---|---|
| 검출·위치 | 원하는 물체를 찾았고 로봇 기준 위치가 맞는가 |
| 접근 | 잡는 자세 바로 위까지 충돌 없이 왔는가 |
| 내려가기 | 물체를 밀어내지 않고 그리퍼가 물체를 감쌌는가 |
| 잡기 | 손가락이 닫혔고 물체와 접촉했는가 |
| 들어 올리기 | 물체가 그리퍼를 따라 올라오는가 |
| 이동·놓기 | 물체가 목표 위치에 놓였는가 |

잡는 자세 "바로 위"에서 멈췄다가 내려가는 이유는, 옆에서 바로 다가가면 그리퍼가 물체를 쳐서 넘어뜨릴 수 있기 때문이다. 반복 시험을 할 때는 물체 위치를 고정한 경우와 매번 조금씩 바꾼 경우를 나눠 기록한다. 한 위치에서 한 번 잡은 결과를 "어디서든 잡는다"로 일반화하지 않는다.

## 8. 문제가 생기면 단계를 나눠 찾는다

| 증상 | 먼저 볼 곳 |
|---|---|
| GPU를 쓰지 않는다 | 추론 실행 장치 설정, 드라이버·CUDA 버전 |
| 검출은 되는데 팔이 빗나간다 | 좌표 변환, 깊이 정보, 단위, 시간 정보 |
| 그리퍼가 물체를 뚫고 들어간다 | 물체 충돌 형상, 잡는 자세, 그리퍼 폭 |
| 동작 계획이 실패한다 | 목표 도달 가능 여부, 관절 한계, 장애물 형상 |
| 계획은 됐는데 못 잡는다 | 접근 방향, 그리퍼 닫는 시점, 접촉·마찰 설정 |
| GPU가 CPU보다 느리다 | 입력 크기, 준비 시간 포함 여부, 데이터 복사 |

단계를 나눠 찾으면 "인식 모델을 더 좋게 바꿨더니 해결된 것 같다"처럼 진짜 원인(예: 좌표 변환 실수)을 가리는 일을 막을 수 있다.

GPU 메모리가 부족하거나 느리면 영상 해상도, 렌더링 설정, 동시에 돌아가는 프로그램을 확인한다. 해상도를 낮추면 계산은 줄지만 작거나 멀리 있는 물체를 놓칠 수 있으므로, 어떤 설정을 왜 골랐는지 기록한다.

## 9. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["Isaac ROS·Isaac Sim 환경 준비"] --> B["RT-DETR 검출 실행"]
    B --> C["CPU·GPU 속도 비교"]
    C --> D["Grasp Editor로 잡는 자세 저장"]
    D --> E["좌표 변환 확인"]
    E --> F["cuMotion·MoveIt 2 동작 계획"]
    F --> G["단계별 Pick & Place 실행·기록"]
```

### 필요 환경

- OS·GPU: Ubuntu와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1, ROS 2 Jazzy를 기준으로 했다.
- 소프트웨어: Isaac ROS(RT-DETR, cuMotion 패키지), MoveIt 2. Isaac ROS 패키지는 버전마다 설치 방법이 달라지므로 공식 문서의 빠른 시작(Quickstart)을 따른다.
- 장면: Isaac ROS 문서의 Isaac Sim 연동 예제(RT-DETR with Isaac Sim, cuMotion MoveIt Plugin with Isaac Sim), Isaac Sim의 Grasp Editor 튜토리얼 장면.

| 순서 | 목적 | 핵심 명령·작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 검출 실행 | `ros2 launch isaac_ros_rtdetr isaac_ros_rtdetr_isaac_sim.launch.py` | 시뮬레이터 영상 위에 물체 상자가 그려진다. |
| 2 | 속도 비교 | 같은 모델·이미지로 CPU·GPU 각각 반복 추론 | 준비 시간을 뺀 지연 시간과 FPS가 장치별로 기록된다. |
| 3 | 잡는 자세 | Tools > Robotics > Grasp Editor | 잡는 자세 YAML이 저장되고 시뮬레이션에서 물체가 들린다. |
| 4 | 좌표 확인 | `ros2 run tf2_ros tf2_echo <로봇 기준> <카메라>` | 물체 위치가 로봇 기준으로 맞게 나온다. |
| 5 | 동작 계획 | cuMotion 플래너 + MoveIt 2 실행 | 충돌 없이 잡는 자세 위까지 궤적이 계획된다. |
| 6 | 전체 실행 | 접근→내려가기→잡기→들기→이동→놓기 | 단계별 성공·실패가 각각 기록된다. |

⚠️ 실행 장치가 정말 GPU인지 먼저 확인한다. 설정 실수로 CPU에서 돌면서 "GPU 결과"로 기록되는 일이 흔하다.

⚠️ 처음에는 물체 위치를 고정하고, 잡기가 안정되면 위치를 조금씩 바꾼다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 같은 모델을 CPU·GPU에서 반복 실행해 지연 시간과 FPS를 재는 스크립트 | 준비 시간 제외, 실제 실행 장치 출력 | 장치별 평균·중앙값·최댓값 지연 시간 표 |
| 카메라 기준 물체 위치를 로봇 기준으로 바꿔 출력하는 노드 | 좌표 이름, 단위(m), 시간 정보 | 로봇 기준 x·y·z가 RViz2 표시와 일치한다. |
| Pick & Place 단계별 성공·실패를 CSV로 남기는 기록 스크립트 | 단계가 나뉘어 기록되는지 | 회차별로 검출·계획·잡기·놓기 결과가 따로 남는다. |

막히면 AI에게 "지금 단계 + OS·Isaac Sim·ROS 2·Isaac ROS 버전 + 실행한 명령 + 에러 메시지 전문"을 함께 주고 물어본다.

## 10. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 물체 검출 vs 잡는 자세 | 검출은 "무엇이 어디쯤", 잡는 자세는 "어느 방향에서 어떻게 잡을지"다. |
| 2D 경계 상자 vs 3D 위치 | 상자는 영상 위 위치일 뿐이고, 팔이 쓰려면 깊이까지 포함한 3D 위치가 필요하다. |
| 지연 시간 vs 처리량 | 한 장에 걸리는 시간과 1초에 처리하는 장 수는 다르다. |
| 추론 속도 vs 작업 전체 속도 | 추론이 빨라도 팔 이동·통신 시간이 크면 전체는 크게 줄지 않는다. |
| 동작 계획 성공 vs 잡기 성공 | 부딪히지 않는 길이 있다는 것과 물체가 손에 들렸다는 것은 다르다. |
| cuMotion vs MoveIt 2 | MoveIt 2는 팔 동작 계획 도구 모음이고, cuMotion은 그 안에서 GPU로 계획을 계산하는 플러그인이다. |
| 시뮬레이션 잡기 vs 실물 잡기 | 충돌 형상과 마찰이 실제와 다르면 결과가 달라진다. |

## 11. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Pick & Place | 물체를 집어 다른 위치로 옮겨 놓는 로봇 작업이다. |
| 물체 검출(object detection) | 영상에서 물체의 종류와 위치를 경계 상자로 찾는 일이다. |
| 경계 상자(bounding box) | 영상 위에서 물체를 둘러싼 네모 영역이다. |
| RT-DETR | 실시간 처리를 목표로 한 트랜스포머 기반 물체 검출 모델이다. |
| 추론(inference) | 학습된 모델로 새 입력의 결과를 계산하는 일이다. |
| 지연 시간(latency) | 입력 하나가 들어와 결과가 나오기까지 걸린 시간이다. |
| 처리량(throughput) | 단위 시간에 처리한 입력 수다. |
| 잡는 자세(grasp) | 물체를 잡기 위한 그리퍼의 위치·방향·손가락 상태다. |
| Grasp Editor | Isaac Sim에서 그리퍼·물체 쌍의 잡는 자세를 만들고 시험하는 도구다. |
| 좌표 변환 | 한 기준(카메라)에서 잰 위치를 다른 기준(로봇)으로 바꾸는 계산이다. |
| 동작 계획(motion planning) | 충돌 없이 목표 자세에 도달하는 관절 움직임을 계산하는 일이다. |
| cuMotion | GPU로 로봇팔 동작 계획을 계산하는 NVIDIA 기술로, MoveIt 2 플러그인으로 쓴다. |
| 손끝(end-effector) | 로봇팔 끝의 그리퍼나 도구, 또는 그 기준점이다. |

### 스스로 점검하기

<details>
<summary>Pick & Place 결과를 단계별로 나눠 기록해야 하는 이유는?</summary>

검출, 위치 추정, 잡는 자세, 동작 계획, 실행은 성공 기준이 서로 다르다. 하나의 숫자로만 기록하면 실패했을 때 어느 단계가 원인인지 알 수 없다.

</details>

<details>
<summary>GPU로 추론을 빠르게 해도 작업 전체가 그만큼 빨라지지 않는 이유는?</summary>

전체 시간에는 영상 전처리, 데이터 복사, 메시지 전송, 동작 계획, 팔 이동 시간도 들어간다. 추론이 차지하는 비중이 작으면 전체 시간은 크게 줄지 않는다.

</details>

<details>
<summary>CPU·GPU 속도를 비교할 때 준비 시간(warm-up)을 빼는 이유는?</summary>

처음 몇 번의 실행에는 모델을 불러오고 초기화하는 시간이 들어가 실제 반복 처리 속도보다 느리게 측정된다. 이를 빼야 공정하게 비교할 수 있다.

</details>

<details>
<summary>2D 경계 상자를 그대로 잡는 위치로 쓰면 안 되는 이유는?</summary>

경계 상자는 영상 위 위치일 뿐 물체까지의 거리(깊이)와 방향을 알려 주지 않는다. 깊이 정보와 좌표 변환으로 로봇 기준 3D 위치를 구해야 한다.

</details>

<details>
<summary>카메라 기준 위치를 로봇 기준으로 바꾸지 않으면 어떤 일이 생기는가?</summary>

팔이 카메라 기준 숫자를 자기 기준으로 잘못 해석해 엉뚱한 곳으로 손을 뻗는다.

</details>

<details>
<summary>동작 계획이 성공했는데도 물체를 못 잡을 수 있는 이유는?</summary>

계획 성공은 충돌 없는 길이 있다는 뜻일 뿐이다. 접근 방향, 그리퍼를 닫는 시점, 충돌 형상과 마찰 설정이 맞지 않으면 물체가 밀리거나 미끄러진다.

</details>

## 12. 다음 글

16일차에는 PL-2M 로봇팔을 Isaac Sim과 Isaac Lab에 가져와, 관절 구조와 좌표를 읽고 관절을 정확히 움직이는 설정(구동 강성·감쇠, 중력 보상)을 살핀다. 그다음 손끝을 목표 위치로 보내는 Reach 과제를 강화학습으로 학습하고 평가한다.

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
14. [Nav2 다중 로봇 주행과 자동 검증: 지도에서 목표 도달까지](https://www.sssrobotics.com/archive/nav2-multi-robot-automated-validation/)
15. GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지 (이 글)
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

- [NVIDIA Isaac ROS — RT-DETR 개념](https://nvidia-isaac-ros.github.io/concepts/object_detection/rtdetr/index.html)
- [NVIDIA Isaac ROS — Tutorial for RT-DETR with Isaac Sim](https://nvidia-isaac-ros.github.io/concepts/object_detection/rtdetr/tutorial_isaac_sim.html)
- [NVIDIA Isaac Sim 5.1 — Grasp Editor](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/robot_simulation/grasp_editor.html)
- [NVIDIA Isaac ROS — Manipulation 개념(cuMotion)](https://nvidia-isaac-ros.github.io/concepts/manipulation/index.html)
- [NVIDIA Isaac ROS — Tutorial for cuMotion MoveIt Plugin with Isaac Sim](https://nvidia-isaac-ros.github.io/concepts/manipulation/cumotion_moveit/tutorial_isaac_sim.html)
- [MoveIt 2 공식 문서](https://moveit.picknik.ai/)
