# USD Explorer로 창고를 직접 재고 떨어뜨려 보기: 측정·단면·물리 실험

> - **날짜 :** 2026-12-18
> - **내용 :** 창고 장면을 눈으로 보는 데서 그치지 않고 통로 폭을 재고, 단면으로 자르고, 물리를 켜서 상자를 떨어뜨려 본다. 5 cm 모자란 통로, 단위 때문에 사라진 창고, 마찰값 하나로 갈린 결과를 예로 들어 배치를 숫자로 판단하는 방법을 입문자 눈높이로 정리한다.

학습일: 2026-12-18

---

## 요약

- 창고 장면을 눈으로만 보면 "넓어 보인다"에서 끝난다. 거리를 재고, 잘라 보고, 물리를 켜서 떨어뜨려 봐야 배치가 쓸 만한지 판단할 수 있다.
- USD Explorer 기반 앱의 측정 도구로 사물함과 팔레트 사이를 재면 1.15 m다. 폭 1.2 m 지게차는 지나가지 못한다. 5 cm 차이는 화면만 봐서는 보이지 않는다.
- 이상한 결과가 나오면 단위부터 의심한다. 단면 도구를 켜자 창고가 사라진 일도, 컨베이어 속도가 100배 어긋난 일도 원인은 m와 cm의 혼동이었다.
- 물리 실험은 값을 하나만 바꿔 가며 한다. 15° 기운 상자가 버티는지 미끄러지는지는 마찰값 하나로 갈렸다.

**English summary:** This note turns a warehouse scene into a testable one. Using a USD Explorer based Kit app, it measures a gap that a forklift cannot pass, fixes a section plane that made the whole scene disappear because of a unit mismatch, adds physics to the app, and runs one-variable experiments on friction, gravity and conveyor speed. Numbers come from lecture demonstrations.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다. 본문의 수치는 강의 시연 기록이다.*

## 이 글을 읽는 순서

[20일차 글](https://www.sssrobotics.com/archive/kit-warehouse-digital-twin/)에서는 디지털 트윈이 무엇이고 어떤 부품으로 이루어지는지 개념을 정리했다. 이번에는 그 창고를 실제로 만져 본다. 개념을 다시 설명하지 않고, **재고, 자르고, 떨어뜨리는 실험**만 다룬다.

1절에서 앱을 준비하고, 2~3절에서 거리와 단면을 확인한다. 4~6절은 물리를 켜고 하는 실험이다. 7절에서 실험 결과를 배치 규칙으로 바꾸고, 8절에 따라 할 순서를 모았다.

## 1. 실험할 앱을 준비한다

NVIDIA의 kit-app-template 저장소에는 앱을 만드는 틀이 들어 있다. 여기서 USD Explorer 틀을 고르면 큰 장면을 둘러보고 검토하는 도구가 갖춰진 앱이 나온다. 명령은 세 개다.

```bash
./repo.sh template new   # Application → USD Explorer 선택, 이름 입력
./repo.sh build          # 앱 만들기
./repo.sh launch         # 실행할 앱을 골라 켜기
```

⚠️ 첫 실행은 그래픽 준비 때문에 10분 넘게 걸릴 수 있다. 화면이 멈춘 것처럼 보여도 터미널에 새 글이 계속 나오면 기다린다.

창고는 Isaac Sim이 제공하는 창고 에셋을 레이어로 깔고, 그 위에 사물함·팔레트·상자를 올려 만든다. 원본 창고 파일은 건드리지 않는다. 상자를 쌓을 때는 눈대중 대신 숫자를 쓴다. 팔레트 윗면이 0.122 m이고 상자 높이가 0.404 m라면, 두 번째 상자의 높이는 0.122 + 0.404 = 0.526 m다.

## 2. 재 본다: 5 cm가 통로를 막는다

### 보기에는 넉넉한 통로

앱의 Measure 도구는 두 점을 찍으면 거리를 알려 준다. 이때 Snap을 꼭짓점(Vertex)으로 맞춰야 한다. 아무 데나 찍으면 비스듬한 거리가 나온다.

사물함과 팔레트 사이를 재니 1.15 m였다. 지게차 폭이 1.2 m이므로 들어가지 못한다.

![위는 5 cm가 모자라 걸리고, 아래는 양옆에 여유를 두고 지나간다](https://www.sssrobotics.com/images/articles/warehouse-measure-section-physics-experiments/diagram-gap.svg)

*위는 5 cm가 모자라 걸리고, 아래는 양옆에 여유를 두고 지나간다*

### 필요한 폭은 "차 폭 + 여유"다

지게차 폭과 똑같은 통로도 실제로는 쓸 수 없다. 운전 오차와 흔들림이 있기 때문이다. 실습에서는 양옆에 0.3 m씩 여유를 두었다.

```text
필요한 통로 폭 = 1.2 m + 0.3 m × 2 = 1.8 m
```

이제 "넓어 보인다"가 아니라 "1.8 m보다 넓은가?"라고 물을 수 있다. 아래 화면에서는 상자에서 컨베이어 다리까지 3.13 m, 팔레트에서 노란 안전선까지 1.94 m가 나왔다. 두 값 모두 1.8 m를 넘으므로 이 자리는 통과다.

![양쪽 여유를 잰 실습 화면(아래쪽 값은 1.94 m). 3.13 m와 1.94 m 모두 기준 1.8 m를 넘는다](https://www.sssrobotics.com/images/articles/warehouse-measure-section-physics-experiments/image-01-mission.webp)

*양쪽 여유를 잰 실습 화면(아래쪽 값은 1.94 m). 3.13 m와 1.94 m 모두 기준 1.8 m를 넘는다*

⚠️ 측정값이나 메모는 검토용 복사본에 저장한다. 원본 장면에 섞이면 다음 실험에서 지워야 할 것이 늘어난다.

## 3. 잘라 본다: 창고가 통째로 사라진 이유

지붕이 있는 창고는 위에서 봐도 안이 보이지 않는다. Section 도구는 가상의 평면으로 장면을 잘라 안쪽을 보여 준다. 그런데 도구를 켜자마자 창고가 전부 사라졌다.

![자르는 평면이 창고 밖 먼 곳에 있으면 전부 잘려 나간다. 창고 안으로 옮기면 내부가 보인다](https://www.sssrobotics.com/images/articles/warehouse-measure-section-physics-experiments/diagram-section.svg)

*자르는 평면이 창고 밖 먼 곳에 있으면 전부 잘려 나간다. 창고 안으로 옮기면 내부가 보인다*

고장이 아니라 **단위 문제**였다. 평면이 처음 생기는 거리를 장면이 cm 단위라고 가정하고 정하는데, 이 창고는 m 단위다. 10 m 앞이어야 할 평면이 1000 m 앞에 생겼고, 그 앞에 있던 창고가 모두 잘려 나갔다.

평면을 창고 안 2.5 m 높이로 옮기면 해결된다. 화면에서 끌어오기에는 너무 멀어서 Script Editor로 위치를 직접 넣는다.

```python
from omni.kit.window.section.common.section_manager import SectionManager
SectionManager().set_widget_position([1.0, -5.5, 2.5])   # x, y, z (m)
```

그다음 Section 창에서 자르는 방향을 Z로 맞춘다.

## 4. 물리를 켠다: 보기만 하던 상자가 떨어진다

### 앱에 물리 기능을 넣는다

USD Explorer 틀은 구경하고 검토하는 앱이라 물리 계산이 빠져 있다. 앱 설정 파일(`.kit`)에서 세 곳을 고치고 다시 빌드한다.

| 고칠 것 | 왜 |
|---|---|
| `"omni.physx.bundle" = {}` 추가 | 물리를 계산하는 기능을 넣는다. |
| `useFabricSceneDelegate`를 `false`로 | 빠른 화면 표시 방식이 물리 결과와 어긋나는 일을 막는다. |
| PlayButton의 `enabled`를 `true`로 | 숨어 있던 재생 버튼을 꺼낸다. |

### 무엇이 움직이고 무엇이 버티는가

물체마다 역할을 정한다. 떨어질 물체에는 강체(Rigid Body)와 충돌 형상을 함께 주고, 받쳐 줄 물체에는 충돌 형상만 준다. 팔레트에까지 강체를 주면 상자를 받치면서 자기도 밀려 다닌다.

위쪽 상자를 높이 1.8 m에 비스듬히 띄워 놓고 재생하면, 떨어져 아래 상자 위에서 멈춘다. 멈춘 높이는 0.528 m였다. 앞에서 계산한 0.526 m보다 2 mm 높다. 물리 엔진은 물체가 겹치지 않도록 아주 얇은 접촉 여유를 두기 때문에, 이 정도 차이는 정상이다.

💡 계산값을 먼저 적어 두면 실험 결과가 맞는지 바로 알 수 있다. 0.4나 0.9가 나왔다면 충돌 형상부터 확인한다.

## 5. 값을 하나만 바꿔 본다

### 마찰: 15°에서 버티는가

두 상자를 15° 기울이고 마찰만 바꿔 두 번 재생했다. 0.9에서는 그대로 있었고 0.05에서는 미끄러졌다. 결과를 미리 계산해 볼 수도 있다. 경사면에서 버티려면 마찰계수가 `tan(각도)`보다 커야 하고, `tan 15°`는 약 0.27이다.

![기울기는 같고 마찰만 다르다. 0.05 쪽 상자만 미끄러진다](https://www.sssrobotics.com/images/articles/warehouse-measure-section-physics-experiments/diagram-friction.svg)

*기울기는 같고 마찰만 다르다. 0.05 쪽 상자만 미끄러진다*

### 중력: 화성에서는 얼마나 천천히 떨어지나

중력을 지구의 9.8에서 화성의 3.7로 바꾸면 같은 높이에서 떨어지는 시간이 늘어난다. 떨어지는 시간은 중력의 제곱근에 반비례하므로 약 1.6배다. 중력이 2.6배 약하다고 2.6배 느려지는 것이 아니다.

### 왜 하나씩 바꾸는가

마찰과 중력을 함께 바꾸고 상자가 미끄러졌다면 무엇 때문인지 말할 수 없다. 값 하나, 재생 한 번, 기록 한 줄이 가장 빠른 길이다. 이 원칙은 [25일차](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)에 AI 정책을 평가할 때도 그대로 쓴다.

## 6. 컨베이어: 20은 20 m가 아니라 20 cm다

벨트가 물건을 실제로 미는 원리는 20일차에 다뤘다. 여기서는 숫자를 넣다가 만난 함정 두 가지만 적는다.

| 함정 | 겉으로 보이는 증상 | 해결 |
|---|---|---|
| 에셋의 단위가 cm | 0.2를 넣었더니 거의 움직이지 않는다. | 초속 20 cm를 원하면 20을 넣는다. |
| 방향의 부호 | -20을 넣었더니 상자가 벽 쪽으로 간다. | 부호를 뒤집어 20을 넣는다. |

앱은 cm 에셋을 m 장면에 넣을 때 **크기**는 맞춰 주지만 **속도값**까지 바꿔 주지는 않는다. 벨트 메시에 Kinematic Enabled를 켜서 벨트 자신은 떨어지지 않게 하고, 표면 속도(Surface Velocity)만 준다.

## 7. 실험을 배치 규칙으로 바꾼다

수업의 마지막 과제는 적재 더미 세 개를 놓되 통로 1.8 m를 지키는 것이다. 좋은 배치안은 그림이 아니라 **확인할 수 있는 문장**으로 끝난다.

| 규칙 | 확인 방법 | 통과 기준 |
|---|---|---|
| 지게차가 지나간다 | Measure로 가장 좁은 곳을 잰다. | 1.8 m 이상 |
| 더미가 무너지지 않는다 | 물리를 몇 초 재생한다. | 상자 높이가 거의 그대로 |
| 안쪽까지 보인다 | Section으로 2.5 m에서 자른다. | 막힌 통로가 없다 |

더미를 옮길 때마다 이 세 가지를 손으로 다시 하려면 번거롭다. [22일차](https://www.sssrobotics.com/archive/kit-extension-warehouse-layout-tools/)에는 이 확인을 버튼으로 만든다.

## 8. 직접 따라가기: 실습 로드맵

### 전체 흐름

```text
앱 만들기 → 장면 저장 → 거리 재기 → 단면 보기 → 물리 켜기 → 하나씩 바꿔 실험 → 규칙으로 정리
```

### 필요 환경

- OS·GPU: Ubuntu 24.04와 NVIDIA RTX GPU를 기준으로 했다.
- 도구: Git과 kit-app-template 저장소. 첫 빌드 때 내려받을 파일이 있으므로 인터넷이 필요하다.
- 장면: Isaac Sim 공개 에셋의 창고(`warehouse_multiple_shelves.usd`)와 상자·팔레트.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 앱 | USD Explorer 틀로 앱을 만들고 켠다. | 창고 장면이 열린다. |
| 2 | 배치 | 팔레트 위에 상자 두 개를 계산한 높이로 놓는다. | 상자가 뜨거나 겹치지 않는다. |
| 3 | 측정 | Snap을 Vertex로 두고 통로를 잰다. | 숫자를 1.8 m와 비교해 말할 수 있다. |
| 4 | 단면 | 평면을 창고 안으로 옮긴다. | 지붕 없이 바닥 배치가 보인다. |
| 5 | 낙하 | 위 상자를 띄우고 재생한다. | 계산한 높이와 몇 mm 차이로 멈춘다. |
| 6 | 마찰 | 값만 0.9와 0.05로 바꾼다. | 하나는 버티고 하나는 미끄러진다. |

⚠️ 재생을 멈추면 물체는 처음 위치로 돌아간다. 떨어진 뒤의 위치가 필요하면 멈추기 전에 적어 둔다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 |
|---|---|
| 선택한 두 Prim 사이의 가장 가까운 거리를 출력하는 스크립트 | 장면 단위가 m인지 cm인지 함께 출력하는지 |
| 상자 N개를 쌓을 높이를 계산하는 함수 | 첫 상자가 팔레트 윗면에서 시작하는지 |
| 재생 전후의 높이를 비교하는 스크립트 | 떨어졌다고 판단하는 기준값이 있는지 |

## 9. 막혔을 때

| 증상 | 먼저 볼 곳 |
|---|---|
| 단면을 켜면 화면이 까맣다 | 평면 위치. 단위 때문에 멀리 생겼을 수 있다. |
| 재생해도 상자가 그대로다 | 강체 설정과 `.kit`의 물리 기능. 고친 뒤 다시 빌드했는지 |
| 상자가 팔레트를 뚫고 떨어진다 | 팔레트의 충돌 형상. 처음부터 겹쳐 놓지 않았는지 |
| 벨트 위 상자가 거의 안 움직인다 | 속도 단위. cm 에셋이면 100배 큰 값을 넣는다. |
| 파일을 고쳤는데 결과가 같다 | 앱에서 바뀐 파일을 다시 불러왔는지. 먼저 저장하면 예전 값이 덮어쓴다. |

## 10. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| USD Explorer | 큰 USD 장면을 둘러보고 재고 메모하는 데 맞춘 Kit 앱 틀이다. |
| 스냅(snap) | 측정점을 꼭짓점이나 모서리에 정확히 붙이는 기능이다. |
| 단면(section) | 가상의 평면으로 장면을 잘라 안쪽을 보는 기능이다. |
| 강체(rigid body) | 중력과 충돌에 따라 움직이는 물체로 만드는 설정이다. |
| 키네마틱(kinematic) | 힘에 밀리지 않고 정해진 대로만 움직이는 강체다. |
| 표면 속도(surface velocity) | 물체는 제자리에 두고 표면만 흐르게 해 위의 물건을 옮기는 값이다. |

### 스스로 점검하기

<details>
<summary>통로가 1.25 m이고 지게차 폭이 1.2 m라면 합격일까?</summary>

들어갈 수는 있지만 양옆 여유가 2.5 cm뿐이다. 0.3 m씩 여유를 두는 기준이라면 1.8 m가 필요하므로 불합격이다.

</details>

<details>
<summary>상자가 계산한 높이보다 2 mm 높게 멈췄다. 고쳐야 할까?</summary>

아니다. 물리 엔진이 두는 접촉 여유로 볼 수 있다. 차이가 수 cm라면 그때 충돌 형상을 확인한다.

</details>

<details>
<summary>30° 경사에서 버티려면 마찰계수가 얼마나 커야 할까?</summary>

tan 30°는 약 0.58이다. 이보다 커야 버틴다.

</details>

<details>
<summary>마찰과 중력을 함께 바꾸면 왜 안 될까?</summary>

결과가 달라져도 어느 쪽 때문인지 알 수 없다. 한 번에 하나만 바꿔야 원인을 말할 수 있다.

</details>

## 11. 다음 글

다음 글에서는 오늘 손으로 한 확인을 버튼 하나로 바꾼다. 창고에 더미를 쌓고, 떨어뜨리고, 로봇의 길을 막는지 검사하는 도구를 만든다.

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
<summary>파트 5. 디지털 트윈과 작업 통합 (17~22편) · 지금 읽는 글</summary>

17. [OpenUSD 작업 부스와 Kit 익스텐션: 레이어·Variant로 장면 구성하기](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)
18. [이동·도킹·컵 인식·집기 통합: 로봇 미션을 단계별로 연결하기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/)
19. [MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)
20. [Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합](https://www.sssrobotics.com/archive/kit-warehouse-digital-twin/)
21. USD Explorer로 창고를 직접 재고 떨어뜨려 보기: 측정·단면·물리 실험 (이 글)
22. [Kit 익스텐션으로 창고 배치 도구 만들기: 쌓고, 떨어뜨리고, 길 검사하기](https://www.sssrobotics.com/archive/kit-extension-warehouse-layout-tools/)

</details>

<details>
<summary>파트 6. 합성 데이터와 로봇 AI 평가 (23~25편)</summary>

23. [합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA Omniverse — Measure Tool](https://docs.omniverse.nvidia.com/extensions/latest/ext_measure-tool.html)
- [NVIDIA Omniverse — Rigid Bodies](https://docs.omniverse.nvidia.com/extensions/latest/ext_physics/rigid-bodies.html)
- [NVIDIA Omniverse USD Explorer — Annotation](https://docs.omniverse.nvidia.com/explorer/latest/features/annotation.html)
- [NVIDIA Omniverse kit-app-template 저장소](https://github.com/NVIDIA-Omniverse/kit-app-template)
