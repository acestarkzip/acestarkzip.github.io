# 로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기

> - **날짜 :** 2026-12-24
> - **내용 :** 시험관을 거치대에 꽂는 로봇팔 AI 정책을 시뮬레이션에서 시험하는 방법을 정리한다. 성공의 기준을 정하고, 기록에서 실패를 세 종류로 나누고, 조건을 하나씩 바꿔 원인을 찾고, 10번의 결과로 어디까지 말할 수 있는지 입문자 눈높이로 설명한다.

학습일: 2026-12-24

---

## 요약

- 로봇 영상 한 편이 성공했다고 정책이 좋은 것은 아니다. 같은 조건으로 여러 번 돌려 성공률을 재고, 실패한 이유까지 나눠 세야 고칠 곳이 보인다.
- GR00T N1.6을 시험관 옮기기에 맞춰 추가 학습한 정책은 익숙한 조건에서 10번 중 5번, 조건을 섞자 10번 중 1번 성공했다. 강의 시연 기록이다.
- 기록에 "꽂았다"는 표시가 있어도 실패일 수 있다. 약 0.4초 동안 그대로 서 있어야 성공으로 센다.
- 10번은 적다. 50%라는 결과로 짐작할 수 있는 진짜 성공률은 24~76%다. 표본 크기를 함께 적어야 정직한 숫자가 된다.

**English summary:** This note evaluates a GR00T N1.6 policy fine-tuned for a SO-101 arm that puts a vial into a rack, entirely in simulation. It explains the observe, act, repeat loop between the policy server and the simulator, how to read episode logs, how to sort failures into three kinds, and why ten episodes cannot settle a comparison. Results come from a lecture demonstration, not from a new run or a real robot.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다. 본문의 성공률은 강의 시연 기록이며, 필자가 새로 실행하거나 실제 로봇으로 잰 결과가 아니다.*

## 이 글을 읽는 순서

[24일차](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)까지는 로봇이 배울 데이터를 다뤘다. 마지막 글은 반대쪽 끝이다. **이미 학습한 정책을 어떻게 시험하고, 결과를 어디까지 믿을 것인가**를 정리한다.

1~2절에서 무엇을 시험하는지 보고, 3~4절에서 성공률을 재고 실패를 나눈다. 5~6절은 조건을 바꾼 시험과 숫자를 읽는 법이다. 학습 방법은 다루지 않는다.

## 1. 무엇을 시험하나

### 시험관을 집어 거치대에 꽂는 일

SO-101은 관절 다섯 개와 그리퍼로 된 작은 로봇팔이다. 설계가 공개되어 있어 직접 만들 수 있다. 이 로봇에게 영어 문장으로 일을 시킨다.

```text
Pick up the vial and place it in the yellow rack
(시험관을 집어 노란 거치대에 놓아라)
```

![시험할 작업의 세 단계. 24일차에 쓴 시뮬레이션 영상의 장면이다](https://www.sssrobotics.com/images/articles/groot-so101-policy-evaluation-success-rate/image-01-task.webp)

*시험할 작업의 세 단계. 24일차에 쓴 시뮬레이션 영상의 장면이다*

### 정책은 본 것을 따라 한다

이 일을 맡은 정책은 GR00T N1.6이다. 카메라 이미지와 문장을 이해해 로봇의 동작을 내놓는 모델이다. 공개된 모델은 이 작업을 모르므로, 사람이 시뮬레이션 로봇을 조종해 만든 시연 75개로 추가 학습했다.

여기에 시험의 핵심이 숨어 있다. 시연 75개에서 본 것과 비슷하면 잘하고, 다르면 어떻게 할지 배운 적이 없다. 그래서 **익숙한 조건**과 **낯선 조건**에서 따로 시험해야 한다.

## 2. 보고, 움직이고, 다시 본다

정책과 시뮬레이터는 따로 켜서 연결한다. 시뮬레이터가 지금 상태를 보내면 정책 서버가 다음 동작 16개를 돌려준다.

![상태를 보내고 동작 16개를 받아 차례로 실행한 뒤, 다시 상태를 보낸다](https://www.sssrobotics.com/images/articles/groot-so101-policy-evaluation-success-rate/diagram-loop.svg)

*상태를 보내고 동작 16개를 받아 차례로 실행한 뒤, 다시 상태를 보낸다*

동작 16개는 시뮬레이션 시간으로 약 0.27초다. 그동안 로봇은 새 이미지를 보지 않는다. 시험관이 미끄러져도 다음 이미지를 볼 때까지는 원래 계획대로 움직인다. 한 번에 받는 동작이 많으면 계산은 줄지만 반응은 늦어진다.

⚠️ 둘을 한 PC에서 켜면 그래픽 메모리가 빠듯하다. 12GB 카드에서 평가할 때 최대 9.6GB까지 썼다. 그것도 쓰지 않는 거리 카메라와 반사 효과를 끈 상태다. 평가할 때는 다른 3D 프로그램을 모두 닫는다.

## 3. 성공률을 잰다

### 성공의 뜻부터 정한다

"꽂으면 성공"으로는 부족하다. 살짝 걸쳤다가 넘어지는 경우가 있기 때문이다. 이 평가의 규칙은 이렇다.

| 항목 | 규칙 |
|---|---|
| 성공 | 시험관이 거치대에 꽂힌 채 약 0.4초 동안 서 있다. |
| 실패 | 7.5초 안에 성공하지 못한다. 그 안에서는 몇 번이든 다시 잡아도 된다. |
| 한 회차 | 시험관이 처음 자리로 돌아간 상태에서 시작해 성공이나 시간 초과로 끝난다. |

### 기록 읽는 법

회차마다 로봇이 한 일이 세 가지 표시로 남는다.

| 표시 | 뜻 | 착각하기 쉬운 점 |
|---|---|---|
| `[GRASP]` | 시험관을 잡아 들었다. | 여러 번 나올 수 있다. 놓치고 다시 잡은 것이다. |
| `[RELEASE]` | 쥐는 힘이 풀렸다. | 떨어뜨려도, 제대로 꽂고 놓아도 같은 표시다. |
| `[RACK]` | 거치대에 꽂힌 것을 처음 확인했다. | 아직 성공이 아니다. 잠시 서 있어야 한다. |

진행 줄에 나오는 성공률도 함정이다. `ep 5` 줄의 숫자는 5회차가 아니라 **4회차까지** 끝난 결과다. 10번의 성공률을 알고 싶으면 `ep 11` 줄을 봐야 한다.

### 결과: 10번 중 5번

![한 칸이 한 회차다. 위는 익숙한 조건, 아래는 조건을 섞은 시험이다](https://www.sssrobotics.com/images/articles/groot-so101-policy-evaluation-success-rate/diagram-episodes.svg)

*한 칸이 한 회차다. 위는 익숙한 조건, 아래는 조건을 섞은 시험이다*

기본 조건에서 10번 중 5번 성공했다. 같은 명령을 한 번 더 돌리자 10번 중 6번이었다. 정책도 조건도 그대로인데 숫자가 움직였다. 이 흔들림은 6절에서 다시 다룬다.

## 4. 실패를 세 종류로 나눈다

성공률 50%만으로는 무엇을 고칠지 알 수 없다. 실패한 회차의 **마지막 표시**를 보고 나눈다.

| 종류 | 마지막 표시 | 의심할 곳 |
|---|---|---|
| 한 번도 못 잡음 | 표시가 없다 | 시험관을 찾는 눈, 다가가는 각도 |
| 잡은 채 끝남 | `[GRASP]` | 옮기는 동작, 거치대를 찾는 눈 |
| 놓친 채 끝남 | `[RELEASE]`나 `[RACK]` | 쥐는 위치와 세기, 꽂는 마지막 동작 |

순서가 중요하다. **먼저** 성공과 실패를 가르고, 실패한 회차만 마지막 표시로 나눈다. 성공한 회차도 `[RELEASE]`로 끝날 수 있기 때문이다.

| 시험 | 못 잡음 | 잡은 채 끝남 | 놓친 채 끝남 | 성공 |
|---|---|---|---|---|
| 기본 조건 | 2 | 0 | 3 | 5 |
| 조건을 섞음 | 1 | 3 | 5 | 1 |

조건을 섞자 "잡은 채 끝남"이 새로 생겼다. 시험관은 잡았는데 거치대로 가지 못했다는 뜻이다. 잡는 연습만 더 시켜서는 풀리지 않을 문제가 하나 드러난 셈이다.

## 5. 낯선 조건에서 시험한다

두 번째 시험에서는 회차마다 세 가지를 무작위로 바꿨다.

| 바꾼 것 | 범위 |
|---|---|
| 로봇의 색 | 네 가지 |
| 조명과 배경 | 밝기, 색온도, 배경 사진 24장 |
| 작업 매트의 각도 | 기본은 약 ±6°, 섞은 시험은 약 ±17° |

결과는 10번 중 1번이었다. 다시 돌렸을 때는 한 번도 성공하지 못했다. 사람 눈에는 여전히 쉬운 장면이지만, 정책에는 시연에서 보지 못한 장면이다.

### 무엇이 범인일까

세 가지를 한꺼번에 바꿨으므로 이 결과만으로는 범인을 모른다. [21일차](https://www.sssrobotics.com/archive/warehouse-measure-section-physics-experiments/)의 마찰 실험과 같은 방법이 필요하다. 한 번에 하나만 켠다.

```text
기본 조건 → 로봇 색만 → 조명·배경만 → 매트 각도만 → 가장 많이 떨어진 조건 찾기 → 그 조건의 시연 더하기
```

⚠️ 설정 파일을 고치기 전에 복사본을 남기고, 평가가 끝날 때마다 기록 파일의 이름을 바꾼다. 다음 평가가 같은 이름으로 덮어쓰면 비교할 근거가 사라진다.

범인을 찾은 뒤의 해결은 두 갈래다. 그 조건의 시연을 더 모으거나, 24일차처럼 있는 시연의 겉모습을 다양하게 바꿔 학습에 더한다. 매트 각도처럼 **움직임 자체가 달라지는 조건**은 겉모습만 바꿔서는 해결되지 않으므로 새 시연이 필요하다.

## 6. 10번으로 어디까지 말할 수 있나

동전을 10번 던져 앞면이 5번 나왔다고 동전이 정확히 반반이라고 확신할 수는 없다. 성공률도 같다. 10번의 결과로 짐작할 수 있는 진짜 성공률의 범위(95% 신뢰구간)는 생각보다 넓다.

![막대는 진짜 성공률이 있을 법한 범위다. 두 막대가 24%에서 40% 사이에서 겹친다](https://www.sssrobotics.com/images/articles/groot-so101-policy-evaluation-success-rate/diagram-interval.svg)

*막대는 진짜 성공률이 있을 법한 범위다. 두 막대가 24%에서 40% 사이에서 겹친다*

5번과 1번의 차이가 우연으로도 나올 수 있는지 계산하면 확률이 약 14%다. 흔히 쓰는 기준 5%보다 크다. 그래서 이렇게 적는 것이 정확하다.

| 과한 말 | 맞는 말 |
|---|---|
| 성공률이 50%인 정책이다. | 시뮬레이션에서 10번 중 5번 성공했다. |
| 조건을 바꾸면 성능이 5분의 1이 된다. | 크게 떨어지는 경향이 보인다. 횟수를 늘려 확인해야 한다. |
| 실제 로봇에서도 절반은 된다. | 실제 로봇에서는 재지 않았다. |

횟수를 늘리면 범위가 좁아진다. 100번 중 50번이라면 같은 50%라도 약 40~60%다. 비교할 정책이나 조건마다 같은 횟수로 돌리고, 결과는 비율이 아니라 "몇 번 중 몇 번"으로 남긴다.

NVIDIA의 SO-101 학습 자료도 이 단계에서 50~70% 정도를 예상하라고 안내하고, 적은 시연으로 만든 정책은 새로운 상황에 약할 수 있다고 설명한다. 50%는 실패가 아니라 **개선을 시작할 기준점**이다.

## 7. 직접 따라가기: 실습 로드맵

### 전체 흐름

```text
정책 서버 켜기 → 화면 보며 3회 → 화면 없이 10회 → 실패 나누기 → 조건 섞어 10회 → 하나씩 켜서 비교
```

### 필요 환경

- OS·GPU: Ubuntu 24.04, NVIDIA GPU 12GB 이상
- 저장 공간: 컨테이너와 정책 파일을 풀려면 약 85GB가 비어 있어야 한다. 시작 전에 가장 먼저 확인한다.
- 도구: Docker. 정책 서버와 시뮬레이터를 각각 컨테이너로 켠다.
- 큰 파일을 받기 어렵다면: 1, 3, 4, 6절은 PC 없이 표만으로도 연습할 수 있다. 위의 회차 결과로 성공률과 실패 종류를 직접 세어 본다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 연결 | 정책 서버를 켜고 시뮬레이터를 붙인다. | 로봇이 시험관 쪽으로 움직인다. |
| 2 | 눈으로 보기 | 화면을 켜고 3회 돌린다. | 표시와 실제 동작을 짝지을 수 있다. |
| 3 | 기준 재기 | 화면 없이 10회 돌린다. | "몇 번 중 몇 번"과 기록 파일이 남는다. |
| 4 | 나누기 | 실패를 세 종류로 센다. | 합계가 10회와 맞는다. |
| 5 | 흔들기 | 조건을 섞어 같은 횟수로 돌린다. | 실패 종류가 어떻게 달라졌는지 말한다. |
| 6 | 범인 찾기 | 조건을 하나씩만 켠다. | 가장 크게 떨어진 조건을 고른다. |

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 |
|---|---|
| 기록 파일에서 회차별 결과를 표로 만드는 스크립트 | `ep N` 줄을 N-1회까지의 결과로 읽는지 |
| 실패를 마지막 표시로 나누는 함수 | 성공한 회차를 먼저 빼는지 |
| 성공 횟수로 신뢰구간을 계산하는 함수 | 표본이 적을 때 쓰는 방법(Wilson 등)인지 |

## 8. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 정책(policy) | 지금 보는 것을 받아 다음 동작을 정하는 모델이다. |
| VLA | 이미지와 문장을 받아 동작을 내놓는 모델의 종류다. |
| 시연(demonstration) | 사람이 로봇을 조종해 보여 준 예시다. |
| 동작 묶음(action chunk) | 한 번에 받아 차례로 실행하는 동작 여러 개다. |
| 성공률 | 성공 횟수를 전체 횟수로 나눈 값이다. 횟수와 함께 적는다. |
| 신뢰구간 | 진짜 값이 있을 법한 범위다. 횟수가 많을수록 좁아진다. |

### 스스로 점검하기

<details>
<summary>기록에 [RACK]이 있는데 실패로 나왔다. 오류일까?</summary>

아니다. 꽂힌 것을 한 번 확인했을 뿐이다. 약 0.4초를 버티지 못하고 넘어지면 실패다. 시연에서도 조건을 섞은 9회차가 그랬다.

</details>

<details>
<summary>ep 6 줄에 60%라고 나왔다. 몇 번 중 몇 번 성공한 것일까?</summary>

5번 중 3번이다. 6회차가 아니라 5회차까지 끝난 결과이기 때문이다.

</details>

<details>
<summary>정책 A는 10번 중 6번, B는 10번 중 5번 성공했다. A를 골라야 할까?</summary>

아직 고를 수 없다. 같은 정책을 다시 돌려도 5번과 6번이 나왔다. 횟수를 늘려 다시 비교한다.

</details>

<details>
<summary>잡은 채 끝나는 실패가 많다. 어떤 시연을 더 모을까?</summary>

잡는 순간보다 잡은 뒤 거치대까지 옮기는 장면이 다양한 시연이 필요하다.

</details>

## 9. 시리즈를 마치며

이 글로 NVIDIA DLI 로보틱스 25일 과정 연구노트를 마친다. 창고를 재는 일부터 AI 정책의 성공률을 읽는 일까지, 마지막 다섯 편의 공통점은 하나다. 눈으로 보고 판단하지 않고 **세고, 재고, 하나씩 바꿔 본다**. 처음부터 다시 보려면 1일차부터 차례로 읽으면 된다.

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
<summary>파트 6. 합성 데이터와 로봇 AI 평가 (23~25편) · 지금 읽는 글</summary>

23. [합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. 로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기 (이 글)

</details>

## References

- [NVIDIA Isaac GR00T 저장소](https://github.com/NVIDIA/Isaac-GR00T)
- [NVIDIA GEAR — GR00T N1.6](https://research.nvidia.com/labs/gear/gr00t-n1_6/index.html)
- [NVIDIA — Sim-to-Real with SO-101 학습 자료](https://docs.nvidia.com/learning/physical-ai/sim-to-real-so-101/latest/index.html)
- [NVIDIA — SO-101 Simulation Evaluation](https://docs.nvidia.com/learning/physical-ai/sim-to-real-so-101/latest/11-sim-evaluation.html)
