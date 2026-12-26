<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7817ca870ead7fc22d3a8 -->

# 회전 역진자 강화학습: 관찰·행동·에너지 보상과 정책 검증

> - **날짜 :** 2026-12-07
> - **내용 :** 회전 역진자를 예제로 관찰과 행동, 물리 주기, 에너지 보상, PPO 학습 로그, 체크포인트 평가를 이해한다.

학습일: 2026-12-07

---

## 요약

- 회전 역진자는 모터 하나로 수평 팔을 움직여 수동 진자를 세우는 부족구동 시스템이다.
- 각도·속도 등의 관찰을 바탕으로 정책은 팔 가속도를 결정한다. 위치와 에너지를 함께 평가하는 보상으로 스윙업과 균형 유지를 학습한다.
- 학습 보상이 상승해도 성공을 보장하지 않는다. 체크포인트마다 성공률·안정화 시간·회전 제한을 독립 평가한다.
- 동일 정책도 물리 특성이 다른 환경에서는 실패할 수 있다. 이를 다음 글의 Sim-to-Real 문제로 연결한다.

**English summary:** This note explains rotary inverted pendulum control in Isaac Lab, including observation and acceleration action design, physics and policy time steps, energy-based reward shaping, PPO training, and independent swing-up evaluation. A second simulated model illustrates the reality gap.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

10일차에서는 사족보행 정책의 관찰 48개와 행동 12개를 읽었다. 이번에는 관찰 6개와 행동 1개로 줄여 **보상 하나를 바꾸면 어떤 움직임이 달라지는지** 따라간다. 관절 두 개의 운동을 본 뒤 스윙업 보상을 설계하고, 따로 만든 평가 기준으로 정책을 비교한다.

한 번 위를 지나가는 진자, 1초 동안 선 진자, 시험 종료까지 서 있는 진자를 구분할 수 있으면 이 글의 핵심을 이해한 것이다.

## 1. 모터 하나로 진자를 세우는 원리

시계추는 아래로 늘어진 상태에서 안정적이다. 반대로 막대기를 손바닥 위에 세우면 조금만 기울어도 넘어진다. 회전 역진자(rotary inverted pendulum)는 두 상황을 한 장치에서 다룬다. 수평으로 회전하는 팔 끝에 위아래로 회전하는 진자가 달려 있고, 팔만 모터로 움직인다. 진자에는 직접 회전 명령을 주지 않는다.

![Isaac Lab의 회전 역진자. 위로 선 막대가 진자이고, 모터는 받침 위의 팔만 돌린다.](https://www.sssrobotics.com/images/articles/rotary-pendulum-reward-policy/image-01-one.webp)

*Isaac Lab의 회전 역진자. 위로 선 막대가 진자이고, 모터는 받침 위의 팔만 돌린다.*

팔을 가속하거나 감속하면 진자의 움직임도 바뀐다. 이 결합을 이용하여 아래에 있는 진자를 여러 번 흔들어 에너지를 쌓고, 위쪽에 도달하면 움직임을 줄여 균형을 유지한다. 첫 과정은 스윙업(swing-up), 두 번째 과정은 균형 유지(balance)다.

| 구성 | 역할 | 제어 가능 여부 |
|---|---|---|
| 수평 회전 팔 | 진자에 간접적으로 힘 전달 | 모터 제어 |
| 진자 | 중력에 따라 회전 | 직접 제어 불가 |
| 관절 센서 | 팔·진자의 각도와 속도 관찰 | 입력 |
| 정책 | 관찰에 따른 팔의 행동 계산 | 학습 대상 |

```mermaid
flowchart LR
    A["정책: 팔 가속도 결정"] --> B["구동 관절: 수평 팔"]
    B --> C["수동 관절: 진자"]
    C --> D["각도와 속도 관찰"]
    D --> A
```

직접 제어할 수 있는 입력보다 움직이는 자유도가 많은 시스템을 부족구동 시스템(underactuated system)이라 한다. 휴머노이드와 같은 구조라는 뜻은 아니지만, 중력과 관성, 구동기 제약 속에서 간접적으로 원하는 자세를 만드는 사고방식은 로봇 제어 전반에 중요하다.

![좌우로 흔들며 에너지를 모은 진자가 위에 도달하면 작은 움직임으로 균형을 잡는다.](https://www.sssrobotics.com/images/articles/rotary-pendulum-reward-policy/diagram-swing.svg)

*좌우로 흔들며 에너지를 모은 진자가 위에 도달하면 작은 움직임으로 균형을 잡는다.*

## 2. 좌표와 성공 조건부터 정한다

진자가 한 바퀴를 돌기 때문에 기준 각도가 중요하다. 수업에서는 아래에서 0인 원래 관절 좌표를 위쪽이 0인 좌표로 바꾼다. 기준을 혼동하면 아래에 있는 진자에 최고 보상을 주는 실수가 생긴다.

| 진자 상태 | θ | cos θ | sin θ |
|---|---:|---:|---:|
| 위쪽 | 0° | 1 | 0 |
| 옆쪽 | 90° | 0 | 1 |
| 아래쪽 | ±180° | -1 | 0 |

179°와 -179°는 숫자로 358° 차이나지만 실제 방향은 2°만큼 떨어져 있다. sin과 cos를 함께 사용하면 회전 경계에서 값이 급격하게 튀는 문제를 피할 수 있다. 하나만 사용하면 서로 다른 방향을 구분하기 어렵다.

평가는 아래에서 출발해 8초 안에 위쪽 ±10° 이내에 들어와 연속 1초 유지하는지를 확인한다. 위를 순간적으로 통과하는 것은 성공이 아니다. 학습 시에는 초기 각도와 속도를 다양하게 만들지만, 성능 비교 시에는 같은 조건을 사용한다. 강의 평가기는 시드 0을 사용하며 매달린 자세 기준 ±0.05 rad에서 시작하고 팔과 초기 속도는 0으로 설정한다. 평가 중 리셋이 일어나지 않도록 에피소드 시간을 시험 시간보다 1초 길게 설정한다.

## 3. 정책은 무엇을 보고 무엇을 움직이는가?

환경이 알고 있는 전체 상태(state)와 정책에 전달하는 관찰(observation)은 다르다. 시뮬레이터는 질량과 관성도 알고 있지만 실제 장치에서 가능한 입력을 중심으로 관찰을 구성할 필요가 있다.

수업의 정책은 관찰 6개와 행동 1개를 사용한다.

| 관찰 | 필요한 이유 |
|---|---|
| 팔 각도 | 회전 경계에 접근하는지 판단 |
| sin θ | 진자가 어느 방향으로 기울었는지 판단 |
| cos θ | 진자가 위 또는 아래에 가까운지 판단 |
| 팔 각속도 | 운동량과 제동 필요 여부 |
| 진자 각속도 | 앞으로 얼마나 빨리 움직일지 파악 |
| 직전 행동 | 기존 구동 명령과 새 명령의 관계 파악 |

행동 a는 -1~1이다. 실제 각도나 토크가 아니라 목표 가속도에 대응한다. 최대 150 rad/s²라면 a=0.5는 75 rad/s²에 해당한다. 물리 스텝마다 기존 목표 속도에 가속도 × 시간 간격을 누적하고, 목표 속도를 ±5 rad/s로 제한한다.

팔 각도가 ±125° 경계에 닿으면 환경이 가속도 명령을 안쪽 방향의 최대값으로 바꾼다. 이미 움직이던 팔은 관성 때문에 경계를 넘어갈 수 있다. 평가에서는 팔 각도 로그의 절댓값 최댓값을 기록한다.

관찰의 ‘직전 행동’에는 직전 정책 스텝의 범위 제한을 거친 정책 출력이 들어간다. 환경이 제동을 걸 때 실제 적용한 가속도는 달라질 수 있다. 속도 목표는 환경 내부에서 누적하며, 정책에는 측정된 팔 각속도가 전달된다. 정책을 다른 환경에 옮길 때는 이 차이가 거동에 영향을 줄 수 있다.

## 4. 물리 주기와 정책 주기가 다른 이유

물리 계산은 작고 빠른 시간 단위로 해야 정교한 움직임을 나타낼 수 있다. 정책은 매 물리 스텝마다 새로운 행동을 결정할 필요가 없다. 몇 번의 물리 스텝마다 정책을 갱신하는 설정을 decimation이라고 한다.

![정책이 행동을 한 번 정하면 물리 계산 12번 동안 그대로 쓴다.](https://www.sssrobotics.com/images/articles/rotary-pendulum-reward-policy/diagram-decim.svg)

*정책이 행동을 한 번 정하면 물리 계산 12번 동안 그대로 쓴다.*

| 수업 설정 | 값 | 의미 |
|---|---:|---|
| 물리 간격 | 1/700초 | 약 1.43 ms |
| Decimation | 12 | 정책 행동 하나당 물리 계산 12회 |
| 정책 간격 | 12/700초 | 약 17.14 ms |
| 정책 주파수 | 약 58.3 Hz | 1초 약 58회 판단 |
| 에피소드 | 8초 | 약 467 정책 스텝 |
| 병렬 환경 | 4,096개 | 동시에 다수의 진자 경험 수집 |
| PPO 수집 길이 | 32스텝 | 환경당 약 0.55초 경험 |

```mermaid
flowchart LR
    A["정책 행동 결정"] --> B["물리 계산 12회"]
    B --> C["관찰·보상·종료 갱신"]
    C --> A
```

PPO의 수집 길이는 에피소드 길이와 같지 않아도 된다. 4,096개 환경에서 32스텝씩 수집하면 iteration당 131,072개의 경험을 얻는다. 여러 환경에서 일정량의 경험을 모아 학습하고, 종료된 환경은 초기화한다. 학습 iteration 1회는 진자를 한 번 세우는 시도 1회가 아니다.

Isaac Lab의 Direct 방식에서는 관찰, 행동, 보상, 종료, 초기화의 각 훅을 환경 코드에서 구현한다. 수업 코드 리뷰에서 살펴본 실행 순서를 따라가면 보상이나 종료 조건을 어느 시점의 상태로 계산하는지 알 수 있다.

| 실행 순서 | 한 번의 정책 스텝에서 일어나는 일 |
|---|---|
| 1. 정책 출력 받기 | 관찰 6개로 행동 1개를 계산하고 범위를 제한한다. |
| 2. 물리 계산 12회 | 같은 정책 출력을 사용한다. 매 물리 스텝마다 제동 조건과 속도 목표를 갱신한다. |
| 3. 종료와 보상 계산 | 리셋 전의 각도와 속도를 사용한다. |
| 4. 리셋과 다음 관찰 | 종료된 환경만 초기화하고 다음 정책 입력을 만든다. |

예를 들어 제한에 걸리지 않은 상태에서 행동 0.5를 12번의 물리 스텝 동안 유지하면, 속도 명령은 약 1.29 rad/s 증가한다. 계산은 75 × 12/700이다. 실제 관절 속도는 구동기와 동역학에 따라 달라진다.

## 5. 보상 설계: 위쪽 위치만 평가하면 충분할까?

### 5-1. 위치 중심 보상

진자가 위쪽에 가까울수록 높은 점수를 부여한다.

**r_upright = (1 + cos θ) / 2**

| 위치 | 점수 |
|---|---:|
| 위 | 1 |
| 옆 | 0.5 |
| 아래 | 0 |

그러나 아래쪽에서 진자를 세우려면 움직임을 크게 만들어야 한다. 처음부터 위쪽에 가깝게 있는 것만 보상하면 중간 높이에서 반복적으로 흔들리는 전략에 머무를 수 있다. 현재 위치만으로 앞으로 목표에 도달할 수 있는지 판단하기 어렵기 때문이다.

### 5-2. 에너지를 활용한 보상

진자를 세우기 위해서는 중력에 맞서 위치에너지를 높여야 한다. 아직 아래쪽에 있어도 빠르게 움직이고 있다면 스윙업에 필요한 운동에너지를 갖고 있을 수 있다. 수업에서는 위에서 정지했을 때 0이 되는 정규화 에너지 지표를 사용한다.

**E = (0.5 × I × ω² + G × (cos θ - 1)) / (2G)**

I는 진자의 관성모멘트, ω는 진자의 각속도, G는 중력 토크의 크기를 나타내는 양수 상수다.

- 아래에서 정지: E=-1. 에너지가 부족하다.
- 위에서 정지: E=0. 목표 에너지다.
- 위쪽을 빠르게 지나감: 운동에너지 때문에 E가 양수가 될 수 있다.

에너지 오차의 절댓값에 상한 2를 적용하고 0.5를 곱해 보상에서 뺀다. 아래에 매달려 정지했을 때 에너지 벌점은 0.5다. 팔이 진자를 흔들어 운동에너지를 쌓으면 같은 높이에서도 목표 에너지에 더 가까워질 수 있다. 이후 위쪽 자세를 선호하도록 위치 보상과 함께 쓴다. 옆으로 누운 진자가 충분히 빠르게 움직여 에너지 오차가 0이 되는 경우에도, 자세 점수는 0.5다.

```mermaid
flowchart TD
    A["아래: 에너지 부족"] --> B["팔의 가감속으로 에너지 축적"]
    B --> C["위쪽 도달"]
    C --> D["움직임 감쇠와 균형 유지"]
```

### 5-3. 불필요한 움직임에는 페널티를 준다

| 보상·페널티 | 유도하는 행동 | 없으면 생길 수 있는 문제 |
|---|---|---|
| 위쪽 정렬 | 진자가 위를 향함 | 목표 자세 무시 |
| 에너지 오차 | 스윙업과 에너지 조절 | 중간 높이 진동 |
| 팔 중심 | 팔이 한쪽으로 크게 움직이지 않음 | 범위 초과 |
| 팔 각속도 페널티 | 불필요한 빠른 팔 운동 감소 | 과도한 팔 운동 |
| 행동 변화 | 급격한 명령 전환 완화 | 구동기 부담 |

강의 기본 보상 구성은 위쪽 정렬 1.0, 에너지 오차 0.5, 팔 각도 제곱 0.02, 팔 각속도 제곱 0.001, 행동 변화량 제곱 0.01이다. 에너지 지표는 진자만의 정규화된 에너지로, 회전 팔과 결합된 전체 시스템의 에너지와는 구분한다.

페널티를 너무 크게 설정하면 진자를 세울 만큼 움직이지 않을 수 있다. 반대로 목표 보상만 크게 하면 지나치게 공격적인 동작을 얻을 수 있다. 각각의 보상 항이 행동에 어떤 영향을 주는지 로그로 확인한다.

## 6. PPO 학습과 로그 해석

PPO(Proximal Policy Optimization)는 수집한 경험을 이용해 정책을 개선하되, 정책이 한 번에 너무 크게 변하는 것을 제한하는 강화학습 알고리즘이다. 행동을 고르는 actor와 예상 누적 보상을 계산하는 critic이 학습에 쓰인다. 실행 시에는 actor가 행동을 출력한다.

![여러 개의 역진자를 한 화면에서 동시에 학습시키는 병렬 환경.](https://www.sssrobotics.com/images/articles/rotary-pendulum-reward-policy/image-02-many.webp)

*여러 개의 역진자를 한 화면에서 동시에 학습시키는 병렬 환경.*

```mermaid
flowchart TD
    A["병렬 환경 경험 수집"] --> B["관찰·행동·보상 기록"]
    B --> C["Actor·Critic 업데이트"]
    C --> D["체크포인트 저장"]
    D --> E["독립 평가"]
    C --> A
```

강의의 PPO 설정에서 actor 은닉층은 64·64, critic 은닉층은 128·128, 할인율은 0.995, 초기 학습률은 0.001, clipping 파라미터는 0.2다. 관찰 정규화를 사용하며 그 통계도 체크포인트에 저장된다. 따라서 추론 환경에서 관찰 순서와 단위를 보존해야 한다.

아래는 강의 시연 기록이며 새로 수행한 학습 실험 결과가 아니다.

| 보상 구성 | 반복 수 | 평균 upright 지표 | 성공 횟수 |
|---|---:|---:|---:|
| 위치 중심 | 300 | 0.5096 | 0/256 |
| 위치 + 에너지 | 600 | 0.9495 | 256/256 |

첫 실험의 TensorBoard 평균 누적 보상은 약 221에서 230으로 올랐지만 upright 지표는 약 0.50~0.51에 머물렀다. 두 번째에서는 평균 에너지 오차 지표도 0.0279로 낮아졌다. 다만 학습 반복 수도 달랐으므로 성능 차이를 에너지 항만의 효과로 단정하면 안 된다. 같은 반복 수와 시드로 통제 실험을 하면 더 정확하다.

이 코드에서 화면에 `Mean episode upright`로 표시되는 값은 환경별 자세 점수를 각 정책 스텝에서 평균하고, 학습기에 수집된 스텝들을 평균한 지표다. 한 진자가 한 에피소드에서 성공했는지 판단하려면 따로 평가해야 한다. 예를 들어 모든 진자가 옆쪽에서 계속 흔들려도 평균 자세 점수는 0.5 근처가 될 수 있다.

보상 항을 비교하는 자체 실험에서는 두 설정에 같은 학습 반복 수와 같은 시작 시드 목록을 사용한다. 각 실험에서 평가 시드, 초기 자세 범위, 시험 시간도 일치시킨다. 그러면 수업 시연에서 함께 달랐던 반복 수의 영향을 줄일 수 있다.

## 7. 성공률이 같아도 체크포인트를 비교한다

학습 중간에 저장한 정책(체크포인트)을 고정된 조건에서 재생하면 어떤 행동이 먼저 학습되고 이후 어떤 값이 개선되는지 확인할 수 있다.

| 에너지 보상 실험 체크포인트 | 강의 평가 |
|---|---|
| 100 | 10/256 성공 |
| 200 | 169/256 성공, 팔 최대 각도 약 129° |
| 300 이후 | 해당 평가 256/256 성공 |
| 400 | 팔 최대 각도 약 126° |
| 500 | 평균 성공 시간 약 1.19초 |
| 599 | 평균 성공 시간 약 1.22초 |

300 이후 시연의 성공 횟수는 같아도 회전 범위와 안정화 시간은 달랐다. 팔이 125° 제동 경계를 넘은 사례까지 확인하면 어떤 체크포인트가 실제 목표에 적합한지 비교할 수 있다.

### 7-1. 한 번 섰는지와 마지막에도 섰는지 기록하기

수업 평가기에서는 엄격하게 `abs(θ) < 10°`인 스텝을 연속해서 세며, 한 번이라도 벗어나면 그 카운트를 0으로 돌린다. 정책 간격은 12/700초이므로 연속 59스텝이 필요하다. 58스텝은 약 0.994초로 판정 기준에 못 미친다.

| 지표 | 읽는 방법 |
|---|---|
| 한 번 이상 섬 | 연속 59스텝 조건을 시험 중에 한 번이라도 만족한 시도 수 |
| 종료 시 각도 범위 안 | 시험의 마지막 샘플이 위쪽 10° 미만에 있는 시도 수 |
| 위쪽 진입 시각 | 1초 유지가 확인된 구간에 처음 들어간 때의 추정치 |
| 팔 최대 각도 | 전체 시도에서 측정한 팔 회전 각도 절댓값의 최댓값 |

어떤 진자가 초반에 59스텝을 버틴 뒤 끝나기 전에 다시 떨어지면 첫 번째 지표에는 성공, 두 번째 지표에는 실패로 기록된다. 강의 표의 성공 시간은 평가기가 1초 유지 확인 시점에서 1초를 빼서 계산한 값이다. 위에 진입한 시점에 가깝다.

### 7-2. 시연 로그를 체크포인트 선택에 쓰기

시연 시간 그래프에서는 0~1.2초 정도 동안 행동이 양·음의 큰 값 사이를 오가며 스윙업을 시도했다. 이후 약 2초부터 진자는 위쪽 약 2° 범위에 머물고 행동 크기가 대체로 ±0.1에 가까워졌다. 팔의 위치를 미세 조절하며 균형을 유지한다.

자료에서는 네 학습 시드의 최종 정책이 각각 이상 환경에서 256/256 성공했다. 이는 해당 시험에서 재현성을 보여 주지만 모든 가능한 초기 상태에서 성공한다는 뜻은 아니다. 평가 시드와 초기 상태를 명시하고, 실패 사례·최대 각도·안정화 시간도 기록해야 한다.

## 8. 다른 환경에 정책을 옮기면 왜 실패할까?

수업에는 학습 환경 외에 현실 조건의 숨은 물리 특성을 모사한 두 번째 Isaac Sim 진자 모델이 있다. 자료에서 real이라고 표시하지만 **실제 하드웨어가 아닌 또 다른 시뮬레이션 모델**이다.

같은 정책을 적용했을 때 이상 환경에서는 256/256 성공한 반면, 대상 환경은 0/20 성공했다. 시간 그래프에서는 처음 약 0.3초부터 거동이 달라지고 대상 진자는 위쪽 45° 이내에도 진입하지 못했다.

```mermaid
flowchart TD
    A["같은 학습 정책"] --> B["이상적 구동기·마찰 모델"]
    A --> C["숨은 물리 특성이 다른 모델"]
    B --> D["시연: 256/256 성공"]
    C --> E["시연: 0/20 성공"]
```

같은 명령에도 물리 반응이 달라지면 다음 관찰과 행동도 달라져 전체 폐루프 궤적이 변한다. 단순히 정책의 신경망 구조를 바꾸기 전에 지연, 마찰, 센서 등의 차이를 구별해야 한다. 12일차의 시스템 식별과 도메인 랜덤화가 이 문제를 다룬다.

## 9. 직접 따라가기: 실습 로드맵

**실습 기준 환경**은 Ubuntu, NVIDIA RTX GPU, Isaac Sim 5.1과 Isaac Lab 2.3.2, RSL-RL, TensorBoard다. 강의에서는 4,096개 환경을 사용했다. 처음 환경을 확인할 때는 공개 Cartpole을 32개 환경으로 짧게 돌리고, 회전 진자 비교 실험에서는 환경 수와 시드를 기록한다.

```mermaid
flowchart TD
    A["공개 Cartpole Direct 예제 실행"] --> B["회전 진자 모델 구성"]
    B --> C["관찰·행동·시간 설정"]
    C --> D["위치 보상 기준 학습"]
    D --> E["에너지 보상 추가"]
    E --> F["체크포인트 독립 평가"]
    F --> G["다른 물리 모델 평가"]
```

| 단계 | 목적 · 핵심 명령 또는 작업 | ✅ 성공 기준 |
|---|---|---|
| 1 | 공식 설치 후 `./isaaclab.sh -p scripts/reinforcement_learning/rsl_rl/train.py --task Isaac-Cartpole-Direct-v0 --num_envs 32 --max_iterations 10 --headless` | 공개 예제의 학습 로그 생성 |
| 2 | 새로 구성한 회전 진자 USD와 두 관절 확인 | 팔만 구동되고 진자는 자유 회전 |
| 3 | DirectRLEnv 기반 관찰·행동·reset 구현 | 입력 6개, 출력 1개, 각도 단위 일치 |
| 4 | 위치 중심 보상 학습 | 시드·학습 설정·CSV 저장 |
| 5 | 에너지와 페널티 추가 | 각 항 로그 분리, 비교 가능 |
| 6 | `tensorboard --logdir logs` 및 공식 play 스크립트로 정책 재생 | 성공률·시간·각도·행동 기록 |
| 7 | 마찰과 구동 반응이 다른 두 번째 시뮬레이션 모델에서 시험 | 학습 환경과 대상 결과 구분 |

공개 Cartpole은 설치와 학습 경로를 확인하는 예제다. 회전 진자 실험은 별도의 USD 모델과 DirectRLEnv 구현이 필요하다. 수업 전용 실습 파일은 공개하지 않으므로, 아래 AI 안내 표처럼 진자 모델·환경·보상 검사·평가기를 직접 만들어 같은 순서로 진행한다. 보상 함수를 고친 뒤에는 학습 전에 보상 검사부터 하고, 정책을 비교할 때는 평가할 체크포인트 파일을 명시한다. 두 번째 물리 모델에서의 평가는 실물 제어가 아니라 별도 시뮬레이션 평가다.

### 9-1. GPU 없이 성공 판정부터 검산하기

다음 코드는 강의의 평가 조건을 독립적으로 이해하기 위해 작성한 예제다. 각도 목록에 대해 ‘한 번 이상 섬’과 ‘종료 시 각도 범위 안’을 반환한다. `python3`로 실행할 수 있다.

```python
from math import ceil


def evaluate_angles(angle_samples_deg, policy_dt=12 / 700):
    required = ceil(1.0 / policy_dt)
    consecutive = 0
    stood_once = False
    upright_at_end = False

    for angle_deg in angle_samples_deg:
        upright_at_end = abs(angle_deg) < 10.0
        consecutive = consecutive + 1 if upright_at_end else 0
        if consecutive >= required:
            stood_once = True

    return stood_once, upright_at_end


assert evaluate_angles([5.0] * 58) == (False, True)
assert evaluate_angles([5.0] * 59) == (True, True)
assert evaluate_angles([5.0] * 59 + [20.0]) == (True, False)
assert evaluate_angles([5.0] * 30 + [10.0] + [5.0] * 30) == (False, True)
print("평가 조건 4개 확인")
```

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 회전 진자 USD와 환경 | 구동과 수동 관절 분리 | 팔 명령에 진자 반응 |
| 보상 단위 테스트 | 위치와 에너지 부호 | 위 1·아래 0, 아래 E=-1 |
| 평가기 | 8초·±10°·연속 1초 | success, settle_time |
| 시간 그래프 | 시간 초·각도 deg·행동 정규화 | 스윙업과 균형 구간 |
| 체크포인트 비교 | 평가 시드·분모·최대 각도 | 후보별 성공률과 실패 수 |

⚠️ 막히면 AI에게 해당 단계·버전·GPU·에러 메시지 전문을 제공한다. 보상 함수를 먼저 바꾸기보다 관찰과 행동 단위를 확인한다. 교육용 GPU 학습은 이 글 작성 중 재실행하지 않았으며 시연 기록을 활용했다.

## 10. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| Rotary pendulum / Cartpole | 회전 팔과 수평 레일의 구조가 다르다. |
| 각도 / 각속도 / 가속도 | 자세, 자세 변화, 속도 변화다. |
| Physics step / Policy step | 물리 해석 간격과 정책 판단 간격이다. |
| Reward / Success | 학습 점수와 독립 목표 달성 판단이다. |
| Episode / Iteration | 한 시도와 정책 업데이트 단위다. |
| Actor / Critic | 행동 출력과 가치 평가다. |
| 에너지 목표 / 자세 목표 | 목표 에너지와 안정된 자세는 별개다. |

## 11. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| Rotary inverted pendulum | 수평 구동 팔로 수동 진자를 세우는 장치 |
| Underactuated | 입력보다 자유도가 많은 시스템 |
| Swing-up | 아래의 진자를 위로 올리는 과정 |
| Balance | 위쪽 자세를 안정적으로 유지 |
| Observation | 정책이 사용하는 입력 정보 |
| Action | 정책이 환경에 전달하는 입력 |
| Decimation | 정책 행동 사이 물리 스텝 수 |
| Reward shaping | 학습에 도움이 되는 보상 항 설계 |
| PPO | 정책을 제한된 폭으로 반복 개선하는 알고리즘 |
| Checkpoint | 특정 학습 시점에 저장한 모델 |
| Reality gap | 학습 모델과 대상 시스템의 거동 차이 |

## 12. 스스로 점검하기

<details>
<summary>진자에 모터 명령을 직접 전달하는가?</summary>

아니다. 수평 팔의 운동으로 수동 진자의 에너지와 자세를 조절한다.

</details>

<details>
<summary>sin과 cos를 함께 사용하는 이유는?</summary>

회전 경계의 불연속을 피하고 방향을 구분하기 위해서다.

</details>

<details>
<summary>물리 700 Hz, decimation 12라면 정책 주기는?</summary>

12/700초인 약 17.14 ms이며 주파수는 약 58.3 Hz다.

</details>

<details>
<summary>위치 보상만으로 부족한 이유는?</summary>

스윙업에 필요한 운동에너지 축적을 직접 보상하지 못하기 때문이다.

</details>

<details>
<summary>위쪽을 순간적으로 지나면 성공인가?</summary>

아니다. 정한 각도 범위에서 연속 1초 유지해야 한다.

</details>

<details>
<summary>256/256 성공이 실제 하드웨어 성능을 증명하는가?</summary>

아니다. 이번 대상 모델도 시뮬레이션이며 실물 검증은 별도다.

</details>

<details>
<summary>최종 체크포인트만 사용하면 되는가?</summary>

아니다. 안정화 시간·회전 범위·여러 조건에서의 재현성도 비교한다.

</details>

## 13. 다음 글

12일차에는 두 진자의 차이를 구동기 지연, 가속도, 마찰 등의 측정으로 좁히고, 다양한 조건에서 학습하여 ONNX 정책을 내보내는 과정을 살펴본다.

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
<summary>파트 3. 강화학습과 Sim-to-Real (9~12편) · 지금 읽는 글</summary>

9. [Physical AI와 Isaac Lab: 로봇이 배우는 가상 환경 만들기](https://www.sssrobotics.com/archive/physical-ai-isaac-lab-environments/)
10. [로봇 강화학습 과제와 보행 정책: 관찰·행동·보상에서 재생까지](https://www.sssrobotics.com/archive/robot-learning-gait-policies/)
11. 회전 역진자 강화학습: 관찰·행동·에너지 보상과 정책 검증 (이 글)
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

- [Isaac Lab 2.3.2 — API 및 DirectRLEnvCfg](https://isaac-sim.github.io/IsaacLab/v2.3.2/source/api/lab/isaaclab.envs.html)
- [Isaac Lab — Direct and Manager MDP](https://isaac-sim.github.io/IsaacLab/main/source/concepts/task_workflows.html)
- [Isaac Lab — 공개 저장소와 학습 스크립트](https://github.com/isaac-sim/IsaacLab)
- [Isaac Sim 5.1 — 공식 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/index.html)

- NVIDIA DLI 과정 강의 시연 기록 — 본문 수치의 출처(비공개 교육 자료, 필자가 재실행한 결과가 아님)
- [Schulman 외 — Proximal Policy Optimization Algorithms](https://arxiv.org/abs/1707.06347)
