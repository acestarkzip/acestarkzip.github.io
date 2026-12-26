<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df78181977bd8e0711e3c69 -->

# PL-2M 관절 제어와 Reach 강화학습: 에셋부터 목표 도달까지

> - **날짜 :** 2026-12-14
> - **내용 :** 로봇팔 PL-2M을 Isaac Sim과 Isaac Lab에 구성하며, 관절 구조와 좌표를 읽는 법, 관절을 목표 각도로 움직이는 구동 설정(강성·감쇠)과 중력 보상의 의미를 설명한다. 손끝을 목표 위치로 보내는 Reach 과제를 강화학습 문제로 만들고, 학습과 평가를 나눠 확인하는 흐름을 초보자 눈높이로 정리한다.

학습일: 2026-12-14

---

## 요약

- 로봇팔을 학습시키기 전에, 팔이 어떤 관절로 이어져 있고 손끝 좌표가 어디인지부터 정확히 읽어야 한다. 정책이 내는 행동 숫자는 관절 순서에 그대로 대응하기 때문이다.
- 관절은 "목표 각도와 지금 각도의 차이"로 힘을 만든다. 차이에 얼마나 세게 반응할지(강성)와 흔들림을 얼마나 눌러 줄지(감쇠)를 정해야 목표를 안정적으로 따라간다.
- 팔을 뻗으면 무게 때문에 처진다. 무게만큼의 힘을 미리 더해 주는 중력 보상은 처짐을 줄이지만, 실제 모터 힘의 한계까지 해결해 주지는 않는다.
- Reach는 손끝을 목표 위치에 가져다 놓는 가장 기본적인 로봇팔 학습 과제다. 학습 곡선이 좋아도 별도 조건에서 성공률·최종 오차를 평가해야 실력을 알 수 있다.

**English summary:** This note sets up the PL-2M robot arm in Isaac Sim and Isaac Lab. It explains how to read the joint tree and end-effector frame, what joint-drive stiffness and damping do, and why gravity compensation reduces sag without guaranteeing real actuator limits. It then frames a Manager-Based Reach task as reinforcement learning and separates training curves from evaluation metrics such as success rate and final position error.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

15일차에는 카메라로 물체를 찾고, 잡는 자세를 정하고, cuMotion으로 팔 동작을 계획했다. 그때 팔은 계획된 길을 따라 움직이는 "명령을 받는 쪽"이었다. 16일차에는 팔 자체를 자세히 본다. 관절이 어떻게 움직이는지 이해하고, 10~12일차에 사족보행·진자로 배운 강화학습을 로봇팔에 적용한다.

1~2절에서 Reach 과제와 로봇 구조·좌표를 읽고, 3절에서 관절 순서를 확인한다. 4~5절은 관절을 움직이는 구동 설정과 중력 보상이다. 6~8절은 Reach를 강화학습 문제로 만들고 학습·평가하는 방법이다. 9절에서 15일차의 동작 계획(MoveIt)과 비교하고, 10절의 실습 로드맵으로 마무리한다.

## 1. Reach: 손끝을 목표 위치로 보내는 과제

### Reach가 기본 과제인 이유

물체를 잡거나, 문을 열거나, 버튼을 누르는 모든 로봇팔 작업은 "손끝을 원하는 곳에 정확히 가져가는 것"에서 시작한다. Reach는 바로 이 능력만 떼어 내서 학습하는 과제다. 물체를 잡거나 충돌을 피하는 문제는 들어 있지 않으므로, 팔의 구조와 제어를 이해하기에 좋다.

```mermaid
flowchart LR
    A["목표 위치 정하기"] --> B["관절 상태·목표 관찰"]
    B --> C["정책이 관절 행동 출력"]
    C --> D["관절 구동"]
    D --> E["손끝 위치 변화"]
    E --> B
```

### 과제를 이루는 요소

| 요소 | 이 과제에서 하는 일 |
|---|---|
| 로봇 모델(PL-2M) | 링크·관절·질량·충돌 형상을 정의한다. |
| 관절 구동(joint drive) | 관절 목표를 실제 힘과 움직임으로 바꾼다. |
| 관찰(observation) | 관절 각도·속도, 손끝과 목표의 상대 위치 등 정책이 보는 숫자다. |
| 행동(action) | 정책이 정하는 각 관절의 목표 변화다. |
| 보상(reward) | 목표에 가까워질수록 점수를 주고, 거친 움직임에는 점수를 깎는다. |
| 종료 조건 | 목표 도달 또는 시간 초과로 한 번의 시도(에피소드)를 끝낸다. |

10일차의 사족보행 정책에서 본 관찰·행동·보상 구조가 로봇팔에도 그대로 쓰인다. 다른 점은 행동이 다리 관절 대신 팔 관절이고, 목표가 "지정 속도로 걷기" 대신 "손끝을 한 점에 놓기"라는 것이다.

## 2. 로봇의 구조와 좌표를 먼저 읽는다

### 링크와 관절의 사슬

로봇팔은 단단한 부품(링크, link)이 관절(joint)로 줄줄이 이어진 사슬이다. 3일차에 URDF로 본 그 구조다.

![PL-2M 로봇의 링크와 좌표 이름을 RViz2에 표시한 화면.](https://www.sssrobotics.com/images/articles/pl2m-joint-control-reach-rl/image-01-joints.webp)

*PL-2M 로봇의 링크와 좌표 이름을 RViz2에 표시한 화면.*

```text
세계 → 받침대(base_link) → 팔 링크들 → 손끝(end-effector) 좌표
```

각 링크 사이의 위치·방향 관계를 모아 둔 것이 좌표 변환 트리(TF 트리)다. Reach에서 가장 중요한 질문은 두 가지다.

- **목표 위치는 어느 기준으로 적혀 있는가?** 받침대 기준인지 세계 기준인지에 따라 같은 숫자가 다른 곳을 가리킨다.
- **손끝 좌표는 정확히 어디에 붙어 있는가?** 마지막 링크의 중심인지, 그리퍼 손가락 사이인지에 따라 "도달했다"의 의미가 달라진다.

축 방향이나 원점이 어긋나면 계산상으로는 목표에 도달했는데 화면에서는 손끝이 엉뚱한 곳에 있는 일이 생긴다. 학습 전에 손끝 좌표를 시각화해 직접 확인한다.

### USD와 URDF

URDF는 링크·관절 관계와 일부 물리 값을 적은 로봇 설명서이고, USD는 장면·물리·외형을 함께 담는 형식이다(3~4일차). URDF를 USD로 가져올 때 기준 좌표와 단위(미터·라디안)가 그대로 유지되는지 확인한다.

## 3. 관절 순서와 종류를 확인한다

### 행동 숫자는 관절 순서와 1:1로 대응한다

정책은 `[0.1, -0.3, 0.0, 0.2, ...]` 같은 숫자 배열을 낸다. 이 배열의 0번이 어느 관절, 1번이 어느 관절인지는 과제 설정의 관절 목록 순서로 정해진다. 순서가 어긋나면 어깨를 움직이라는 명령이 팔꿈치로 가고, 학습이 아무리 잘돼도 팔은 엉뚱하게 움직인다.

| 확인할 질문 | 어디서 보나 |
|---|---|
| 어떤 관절을 제어하나 | 관절 이름 목록과 행동 설정의 관절 목록 |
| 관절이 어느 축으로 도나 | USD의 관절 축과 좌표 |
| 움직일 수 있는 범위는 | 위치·속도·힘 한계 값 |
| 시작 자세가 안전한가 | 시작 관절 각도에서 충돌이 없는지 |
| 손끝은 어디인가 | 손끝 좌표 시각화 |

### 관절의 종류

| 종류 | 움직임 | 행동에 들어가나 |
|---|---|---|
| 회전 관절(revolute) | 한 축을 중심으로 돈다. | 보통 들어간다. |
| 고정 관절(fixed) | 움직이지 않는다. | 들어가지 않는다. |
| 그리퍼 관절 | 손가락을 열고 닫는다. | Reach에서는 보통 빼거나 고정한다. |

### 하나씩 움직여 본다

"전체 관절이 움직인다"는 확인으로는 부족하다. 관절 하나에만 작은 목표를 주고, 그 관절이 맞는 방향으로 도는지 확인한다. 부호가 반대인 관절이 하나만 있어도 학습은 엉뚱한 방향으로 흐른다.

## 4. 관절을 목표 각도로 움직이는 구동 설정: 강성과 감쇠

### 스프링과 완충기로 이해하기

시뮬레이터의 관절 구동은 관절에 "보이지 않는 스프링과 완충기"를 단 것과 비슷하다.

- **강성(stiffness):** 목표 각도와 지금 각도의 차이가 클수록 더 세게 당기는 스프링의 세기다.
- **감쇠(damping):** 관절이 빨리 움직일수록 반대로 눌러 흔들림을 줄이는 완충기의 세기다.

```text
관절 힘(토크) ≈ 강성 × (목표 각도 − 현재 각도) − 감쇠 × 현재 각속도
```

이 식은 제어공학의 PD 제어(비례·미분 제어) 형태다. 1일차에 본 PID 제어에서 적분 항을 뺀 모양이다. 실제 Isaac Sim 구동 설정에는 단위, 계산 방식(solver), 힘 한계 같은 요소가 더 있으므로 정확한 값은 해당 속성 정의에서 확인한다.

### 값이 너무 작거나 크면

| 설정 | 생기는 일 |
|---|---|
| 강성이 너무 작음 | 목표까지 잘 못 가고, 무게 때문에 처진다. |
| 강성이 너무 큼 | 순간적으로 큰 힘이 나고, 흔들리거나 계산이 불안정해진다. |
| 감쇠가 너무 작음 | 목표 근처에서 계속 흔들린다(진동). |
| 감쇠가 너무 큼 | 움직임이 느려지고 목표에 늦게 도착한다. |

적당한 값은 로봇마다 다르다. 하나씩 바꿔 가며 목표 각도로 갈 때 흔들림과 도착 시간을 함께 본다.

![강성은 같고 감쇠만 다를 때 관절이 목표 각도에 도착하는 모습.](https://www.sssrobotics.com/images/articles/pl2m-joint-control-reach-rl/diagram-pd.svg)

*강성은 같고 감쇠만 다를 때 관절이 목표 각도에 도착하는 모습.*

## 5. 중력 보상: 무게만큼 미리 받쳐 준다

### 팔을 뻗으면 처지는 이유

팔을 수평으로 길게 뻗으면 팔 무게가 어깨 관절을 아래로 돌리려는 힘(중력 토크)이 커진다. 4절의 스프링은 각도 차이가 생겨야 힘을 내므로, 무게를 버티려면 목표보다 조금 처진 자리에서 멈추게 된다. 이 남는 오차를 줄이는 방법이 중력 보상(gravity compensation)이다.

![무게를 미리 받쳐 주는 힘을 더하면 팔이 목표 높이에 머문다.](https://www.sssrobotics.com/images/articles/pl2m-joint-control-reach-rl/diagram-gravity.svg)

*무게를 미리 받쳐 주는 힘을 더하면 팔이 목표 높이에 머문다.*

### 중력 보상이 하는 일

중력 보상은 로봇 모델의 링크 질량·무게 중심·자세로 "지금 각 관절에 걸리는 중력 토크"를 계산하고, 그만큼의 힘을 구동 명령에 미리 더한다. 사람이 무거운 짐을 들 때 처음부터 그 무게만큼 힘을 주는 것과 비슷하다.

| 확인할 것 | 이유 |
|---|---|
| 링크 질량·무게 중심 값 | 모델이 틀리면 계산한 중력 토크도 틀린다. |
| 관절 부호 | 부호가 반대면 처짐을 오히려 키운다. |
| 보상 전·후 비교 | 위치 오차, 흔들림, 도착 시간이 실제로 줄었는지 |
| 힘 한계 | 보상을 더한 힘이 관절 힘 한계에 닿지 않는지 |

### 중력 보상의 한계

중력 보상은 무게를 없애지 않는다. 계산한 힘만큼 모터가 더 일해야 한다. 시뮬레이션에서 잘 버틴다고 실제 모터가 그 힘을 오래 낼 수 있는지(연속 토크 한계, 열)는 알 수 없다. 12일차에 본 것처럼 실제 장비의 특성은 따로 측정하고 검증해야 한다.

## 6. Reach를 강화학습 문제로 표현한다

### 정책이 보고, 하는 것

정책은 매 순간 관찰(관절 각도·속도, 손끝과 목표의 상대 위치, 직전 행동)을 보고 행동(각 관절의 목표 변화)을 낸다. 시뮬레이터는 그 행동으로 팔을 움직이고, 보상을 계산해 돌려준다.

![작업대마다 로봇팔을 하나씩 두고 Reach를 병렬로 실행한 장면. 색깔 축은 좌표의 방향을 나타낸다.](https://www.sssrobotics.com/images/articles/pl2m-joint-control-reach-rl/image-02-reach.webp)

*작업대마다 로봇팔을 하나씩 두고 Reach를 병렬로 실행한 장면. 색깔 축은 좌표의 방향을 나타낸다.*

### 보상 설계

| 보상·조건 | 의도 | 잘못 설계하면 |
|---|---|---|
| 목표까지 거리 | 손끝을 목표로 가게 한다. | 너무 약하면 목표를 무시한다. |
| 목표 도달 보너스 | 허용 거리 안에 들어오면 추가 점수 | 허용 거리가 너무 좁으면 성공을 거의 못 본다. |
| 행동 크기·변화 벌점 | 매끄러운 움직임을 유도한다. | 너무 크면 팔이 거의 안 움직인다. |
| 관절 한계 벌점 | 움직일 수 있는 범위 안에 머물게 한다. | 한계를 잘못 넣으면 목표 자체에 못 간다. |
| 시간 초과 | 한 시도가 끝없이 이어지지 않게 한다. | 너무 짧으면 도달할 시간이 없다. |

11일차에 회전 역진자의 보상을 바꾸면 행동이 달라지는 것을 봤다. 로봇팔도 같다. 보상을 고칠 때는 한 번에 하나만 바꾸고, 항별 점수와 끝난 이유(도달·시간 초과)를 기록해야 무엇이 행동을 바꿨는지 알 수 있다.

## 7. Manager-Based 환경으로 과제를 구성한다

### 관리 단위로 나눠 조립하는 방식

Isaac Lab의 Manager-Based 방식은 관찰·행동·보상·초기화 이벤트·종료 조건을 각각의 관리 단위(manager)로 나누고, 항목(term)을 조합해 과제를 만든다. 10일차에 본 Direct 방식이 "한 파일에 모든 계산을 직접 쓰는" 방식이라면, Manager-Based는 "레고처럼 항목을 끼워 맞추는" 방식이다. 보상 항목 하나를 바꾸거나 빼기 쉽다.

### 설정을 읽는 순서

1. 로봇과 장면 요소가 제대로 연결되었는지 본다.
2. 관찰 항목의 좌표 기준·단위·개수를 본다.
3. 행동 항목의 관절 목록·크기 배율·한계를 본다.
4. 보상 항목별 계산식·가중치를 본다.
5. 초기화 이벤트가 로봇 자세와 목표를 어떻게 정하는지 본다.
6. 종료 조건과 시간 초과를 본다.

### 학습 전에 한 환경으로 먼저 확인

학습 전에 환경 하나만 띄워 초기화하고, 관찰과 행동 배열의 크기와 값 범위를 출력해 본다. GPU 병렬 학습은 수천 개 환경을 동시에 돌리므로, 설정이 틀려 있으면 틀린 경험을 수천 배 빠르게 쌓을 뿐이다.

Isaac Lab에는 공개 Reach 예제(예: Franka 로봇팔의 Reach 과제)가 있어, 구조를 익힐 때 참고하기 좋다.

## 8. 학습과 평가를 나눠 본다

### 학습 곡선만으로는 부족하다

학습 중 평균 보상이 올라간다는 것은 "보상 기준으로" 나아지고 있다는 뜻이다. 실제로 손끝이 목표에 얼마나 정확히, 안정적으로 가는지는 별도로 평가해야 한다. 10일차에서 본 것처럼 보상 숫자와 실제 동작 모습이 다를 수 있다.

### 평가 지표

| 지표 | 무엇을 재나 |
|---|---|
| 성공률 | 허용 거리 안에 들어온 시도의 비율 |
| 최종 위치 오차 | 끝났을 때 손끝과 목표 사이 거리 |
| 정착 시간 | 허용 범위에 들어와 머물기까지 걸린 시간 |
| 한계 위반 | 관절 각도·힘 한계를 넘었는지 |
| 반복성 | 여러 시작 자세·목표에서 결과가 얼마나 고른지 |

평가는 학습 때 쓰지 않은 시작 자세와 목표 위치로 한다. 학습한 목표만 잘 맞히고 새 목표에서 틀린다면, 외운 것이지 배운 것이 아니다.

## 9. 강화학습 정책과 동작 계획(MoveIt)은 어떻게 다른가

15일차에는 MoveIt 2와 cuMotion으로 팔 동작을 계획했다. 같은 Reach를 두 방식으로 풀 수 있다.

| 구분 | 강화학습 정책 | 동작 계획(MoveIt) |
|---|---|---|
| 동작을 정하는 방식 | 경험으로 학습한 정책이 관찰에서 행동을 바로 계산한다. | 로봇 모델과 장애물 장면에서 목표까지의 궤적을 탐색한다. |
| 준비 | 많은 시뮬레이션 학습이 필요하다. | 로봇 모델과 장면 설정이 필요하다. |
| 장점 | 빠른 반응, 모델링하기 어려운 상황에 대응 가능 | 충돌·관절 한계를 명시적으로 다루고, 결과를 설명하기 쉽다. |
| 확인할 점 | 학습하지 않은 상황에서의 동작 | 계획 시간, 장면 모델의 정확도 |

어느 하나가 언제나 낫지 않다. 작업 목표, 실시간성, 데이터, 검증 가능성에 따라 고르고, 실제 시스템에서는 둘을 함께 쓰기도 한다. 9일차에 본 "고전 기술과 AI는 대체가 아니라 함께 쓰인다"는 관계가 여기서도 그대로다.

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["로봇팔 에셋 불러오기"] --> B["관절 목록·손끝 좌표 확인"]
    B --> C["관절 하나씩 움직여 부호 확인"]
    C --> D["강성·감쇠 조정"]
    D --> E["중력 보상 전·후 비교"]
    E --> F["Reach 과제 설정 읽기"]
    F --> G["환경 하나로 관찰·행동 확인"]
    G --> H["병렬 학습"]
    H --> I["새 목표로 평가·재생"]
```

### 필요 환경

- OS·GPU: Ubuntu와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1, Isaac Lab 2.3을 기준으로 했다.
- 로봇: 수업에서는 PL-2M을 썼다. 따라 할 때는 Isaac Lab에 포함된 공개 로봇팔(예: Franka)과 공개 Reach 과제로 같은 흐름을 익힐 수 있다.
- Isaac Lab은 공식 설치 문서에 따라 설치하고, 학습 스크립트 경로와 과제 이름은 설치한 버전의 문서로 확인한다.

| 순서 | 목적 | 핵심 명령·작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 구조 확인 | 관절 이름·순서, 손끝 좌표 출력·시각화 | 행동 설정의 관절 순서와 실제 순서가 같다. |
| 2 | 부호 확인 | 관절 하나씩 작은 목표 각도 주기 | 각 관절이 예상한 방향으로 돈다. |
| 3 | 구동 조정 | 강성·감쇠 값 바꿔 목표 각도 추종 | 흔들림 없이 목표 근처에 멈춘다. |
| 4 | 중력 보상 | 보상 끄고·켜고 팔을 수평으로 | 켰을 때 처짐(위치 오차)이 줄고 힘 한계 안이다. |
| 5 | 학습 | `./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py --task Isaac-Reach-Franka-v0 --headless` | 평균 보상이 오르고 에피소드 길이가 안정된다. |
| 6 | 평가·재생 | 같은 폴더의 `play.py`로 체크포인트 재생 | 새 목표에서도 손끝이 목표에 머문다. |

⚠️ 관절 순서·부호 확인(1~2단계)을 건너뛰고 학습부터 돌리지 않는다. 학습이 안 되는 원인 중 가장 찾기 어렵다.

⚠️ 강의 시연 결과를 내 결과처럼 기록하지 않는다. 직접 돌린 결과만 수치로 남긴다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 로봇팔의 관절 이름·순서·한계를 출력하는 스크립트 | 설치한 Isaac Lab 버전의 API인지 | 관절 번호·이름·각도 범위 표 |
| 학습한 정책을 새 목표 100개로 평가해 성공률·최종 오차를 내는 스크립트 | 학습에 쓰지 않은 목표인지, 허용 거리가 명시됐는지 | 성공률, 평균·최대 최종 오차, 정착 시간 |
| 보상 항목별 값을 기록해 그래프로 그리는 코드 | 항목이 모두 기록되는지 | 학습 중 항목별 보상 변화 그래프 |

막히면 AI에게 "지금 단계 + OS·Isaac Sim·Isaac Lab 버전 + 실행한 명령 + 에러 메시지 전문"을 함께 주고 물어본다.

## 11. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| Reach vs 잡기(grasp) | Reach는 손끝을 한 점에 놓는 것이고, 잡기는 물체와의 접촉과 들어 올리기까지 포함한다. |
| 강성 vs 감쇠 | 강성은 각도 차이에 반응하는 세기, 감쇠는 움직이는 속도를 눌러 흔들림을 줄이는 세기다. |
| 중력 보상 vs 무게 제거 | 중력 보상은 무게만큼 힘을 더해 줄 뿐, 모터가 감당할 힘은 그대로다. |
| 관찰 vs 상태 | 상태는 시뮬레이터가 아는 전체 정보, 관찰은 그중 정책에 보여 주는 숫자다. |
| Manager-Based vs Direct | 항목을 조립하는 방식과, 한곳에 계산을 직접 쓰는 방식이다. |
| 학습 곡선 vs 평가 결과 | 보상 상승은 보상 기준의 개선이고, 실제 정확도는 별도 평가로 확인한다. |
| 강화학습 정책 vs 동작 계획 | 학습한 반응과, 모델 기반 경로 탐색이다. 상황에 따라 고르거나 함께 쓴다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Reach 과제 | 로봇팔 손끝을 목표 위치로 가져가는 기본 학습 과제다. |
| 손끝(end-effector) | 로봇팔 끝의 도구·그리퍼, 또는 그 기준 좌표다. |
| TF 트리 | 링크 사이의 위치·방향 관계를 나무 구조로 모은 것이다. |
| 회전 관절(revolute joint) | 한 축을 중심으로 회전하는 관절이다. |
| 관절 구동(joint drive) | 관절 목표와 현재 상태의 차이로 힘을 만드는 시뮬레이터 설정이다. |
| 강성(stiffness) | 목표 각도와의 차이에 얼마나 세게 반응할지 정하는 값이다. |
| 감쇠(damping) | 관절 속도에 반대로 작용해 흔들림을 줄이는 값이다. |
| PD 제어 | 오차(비례)와 오차 변화(미분)로 제어 입력을 정하는 방식이다. |
| 중력 보상 | 계산한 중력 토크만큼 구동 힘을 미리 더해 처짐을 줄이는 방법이다. |
| Manager-Based 환경 | 관찰·행동·보상·이벤트·종료를 항목 단위로 조립하는 Isaac Lab 과제 구성 방식이다. |
| 정착 시간 | 목표 허용 범위에 들어와 머물기까지 걸린 시간이다. |
| MoveIt 2 | 로봇 모델과 장면으로 충돌 없는 팔 궤적을 계획하는 ROS 2 도구 모음이다. |

### 스스로 점검하기

<details>
<summary>학습 전에 행동 배열의 관절 순서를 확인해야 하는 이유는?</summary>

행동 숫자는 관절 순서와 1:1로 대응한다. 순서가 어긋나면 한 관절에 보낸 명령이 다른 관절로 가서, 학습이 잘돼도 팔이 엉뚱하게 움직인다.

</details>

<details>
<summary>목표 위치의 기준 좌표를 확인해야 하는 이유는?</summary>

같은 숫자라도 받침대 기준인지 세계 기준인지에 따라 다른 위치를 가리킨다. 기준이 다르면 계산상 도달해도 실제 손끝은 다른 곳에 있다.

</details>

<details>
<summary>강성은 높이고 감쇠는 너무 낮게 두면 어떤 일이 생기는가?</summary>

목표 쪽으로 세게 당기지만 움직임을 눌러 주는 힘이 약해, 목표 근처에서 계속 흔들리는 진동이 생긴다.

</details>

<details>
<summary>중력 보상을 켜면 실제 로봇도 무게 문제가 해결되는가?</summary>

아니다. 중력 보상은 무게만큼 힘을 미리 더해 처짐을 줄일 뿐, 모터는 그 힘을 실제로 내야 한다. 실제 모터의 연속 토크와 열 한계는 따로 확인해야 한다.

</details>

<details>
<summary>보상이 높은데 최종 위치 오차가 크다면 무엇을 확인할까?</summary>

거리 보상이 다른 항(행동 벌점 등)보다 약한지, 도달 허용 거리와 시간 초과 설정이 적절한지, 손끝 좌표가 맞게 붙어 있는지 확인한다.

</details>

<details>
<summary>학습에 쓰지 않은 목표로 평가해야 하는 이유는?</summary>

학습한 목표만 잘 맞히는 정책은 일반적인 도달 능력을 배운 것이 아니라 특정 목표를 외운 것일 수 있다. 새 목표에서의 성공률과 오차가 실제 실력을 보여 준다.

</details>

## 13. 다음 글

17일차에는 로봇이 일할 작업 공간을 만든다. OpenUSD의 참조(reference)·지연 로딩(payload)·선택지(variant)·레이어(layer)로 작업 부스를 조립하고, Kit 익스텐션으로 장면 정보를 읽고 조작하는 도구를 만든다.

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
15. [GPU 가속 인식과 Pick & Place: 물체 검출에서 로봇팔 동작까지](https://www.sssrobotics.com/archive/gpu-perception-pick-place/)
16. PL-2M 관절 제어와 Reach 강화학습: 에셋부터 목표 도달까지 (이 글)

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

- [NVIDIA Isaac Lab 공식 문서](https://isaac-sim.github.io/IsaacLab/main/index.html)
- [Isaac Lab — Creating a Manager-Based RL Environment](https://isaac-sim.github.io/IsaacLab/main/source/tutorials/03_envs/create_manager_rl_env.html)
- [Isaac Lab — Available Environments](https://isaac-sim.github.io/IsaacLab/main/source/overview/environments.html)
- [NVIDIA Isaac Lab 공개 저장소](https://github.com/isaac-sim/IsaacLab)
- [NVIDIA Isaac Sim 5.1 공식 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/index.html)
- [MoveIt 2 공식 문서](https://moveit.picknik.ai/)
