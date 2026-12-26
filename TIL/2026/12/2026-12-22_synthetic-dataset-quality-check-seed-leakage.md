# 합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수

> - **날짜 :** 2026-12-22
> - **내용 :** 작은 오리 로봇의 카메라로 만든 합성 데이터셋을 학습에 넣기 전에 점검한다. 이름표가 빠진 공, 거리별로 쏠린 분포, 오류 없이 지나간 설정 오타, 학습용과 검증용에 나뉘어 들어간 쌍둥이 이미지를 찾아 고치는 방법을 입문자 눈높이로 정리한다.

학습일: 2026-12-22

---

## 요약

- 합성 데이터는 시뮬레이터가 정답까지 적어 주지만, 그대로 믿으면 안 된다. 이름표를 빠뜨린 공은 화면에 있어도 정답에서 조용히 빠진다.
- 데이터셋은 장수가 아니라 분포로 본다. 100장을 만들어도 2~3 m 떨어진 공이 9개뿐이면 멀리 있는 공은 배우기 어렵다.
- 시드(seed)를 기록하면 문제가 생긴 이미지 한 장만 똑같이 다시 만들 수 있다. 설정 이름의 오타는 오류 없이 지나가므로 통계로 잡는다.
- 조명만 바꾼 쌍둥이 이미지는 학습용과 검증용에 나눠 넣으면 안 된다. 같은 배치끼리 묶어서 나눈다.

**English summary:** This note audits a small synthetic detection dataset made in Isaac Sim with a duck-shaped robot's head camera. It covers joint drives that sagged after import, an object that got no label, box size versus distance, coverage statistics, seeds that make a single frame reproducible, a silent config typo, and a train/validation split that keeps relit copies of the same layout together.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다. 사진은 실습 화면이고, 통계 수치는 강의 시연 기록이다.*

## 이 글을 읽는 순서

[7일차](https://www.sssrobotics.com/archive/hil-sdg-domain-gap/)에 합성 데이터가 왜 필요하고 어떻게 학습에 쓰는지 봤다. 이번 글은 그 앞 단계, **학습에 넣기 전에 데이터셋을 점검하는 일**만 다룬다.

1절에서 카메라를 단 로봇을 준비하고, 2~3절에서 정답이 제대로 적히는지 본다. 4~6절은 데이터셋 전체의 점검이다. 분포, 재현, 나누기 순서로 간다.

## 1. 카메라를 단 오리 로봇

### 불러오고 색을 입힌다

이번 로봇은 머리에 카메라가 달린 작은 오리 로봇 Microduck이다. URDF를 Isaac Sim에 불러오면 처음에는 새하얗다. 색은 원본을 고치지 않고 색만 담은 레이어를 위에 얹어 입혔다.

![불러온 오리 로봇. 색 레이어를 얹으면 원본 파일은 그대로 두고 겉모습만 바뀐다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/image-01-duck.webp)

*불러온 오리 로봇. 색 레이어를 얹으면 원본 파일은 그대로 두고 겉모습만 바뀐다*

### 재생하자 주저앉았다

재생 버튼을 누르자 로봇이 자세를 잡지 못하고 주저앉았다. 관절 강성은 설정한 값 그대로였다. 원인은 관절 14개의 **구동 방식**이었다.

![몸통을 고정하고 재생한 모습. 관절 값은 같고 구동 방식만 바꿨다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/image-02-sag.webp)

*몸통을 고정하고 재생한 모습. 관절 값은 같고 구동 방식만 바꿨다*

| 구동 방식 | 강성 숫자를 어떻게 쓰나 | 이 로봇에서 |
|---|---|---|
| acceleration | 관절이 움직일 무게를 곱해 힘을 정한다. | 부품이 아주 가벼워 힘이 너무 작았다. |
| force | 숫자를 그대로 힘으로 쓴다. | 설정한 값대로 버텼다. |

이 로봇의 강성 값은 0.0097 정도로 작다. force 방식에 맞춰 정한 작은 숫자를 acceleration 방식으로 읽으니 중력을 이기지 못했다. Script Editor에서 14개를 한꺼번에 바꾸자 자세를 유지했다.

```python
import omni.usd
from pxr import Usd

stage = omni.usd.get_context().get_stage()
for p in Usd.PrimRange(stage.GetPrimAtPath("/World/Duck/joints")):
    a = p.GetAttribute("drive:angular:physics:type")
    if p.GetTypeName() == "PhysicsRevoluteJoint" and a:
        a.Set("force")
```

💡 관절이 처질 때 강성부터 100배 올리기 쉽다. 그 전에 구동 방식을 확인하면 숫자를 망가뜨리지 않고 끝난다.

### 로봇의 눈으로 본다

오리는 키가 작아서 사람의 다리와 바닥이 화면을 채운다. 사람 눈높이에서 찍은 사진으로 학습한 모델이 이 로봇에서 잘 안 되는 이유가 바로 이것이다. 데이터는 **실제로 쓸 카메라 높이에서** 만들어야 한다.

![왼쪽은 놀이방 전체, 오른쪽은 오리의 머리 카메라가 본 화면](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/image-03-room.webp)

*왼쪽은 놀이방 전체, 오른쪽은 오리의 머리 카메라가 본 화면*

## 2. 이름표가 없으면 정답도 없다

시뮬레이터가 정답 상자를 그리려면 물체에 "이것은 공이다"라는 이름표(semantic label)가 있어야 한다. 장면에 골프공을 넣고 이름표를 깜빡했더니, 화면에는 공이 보이는데 상자가 없었다.

![같은 장면을 두 번 만든 결과. 왼쪽 아래 흰 골프공에 이름표를 붙이자 상자가 생겼다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/image-04-golf.webp)

*같은 장면을 두 번 만든 결과. 왼쪽 아래 흰 골프공에 이름표를 붙이자 상자가 생겼다*

오류 메시지는 나오지 않는다. 이 이미지로 학습하면 모델은 "저 흰 공은 공이 아니다"라고 배운다. 상자가 틀린 것보다 찾기 어려운 실수다.

그래서 이름표를 붙이기 전과 후의 정답을 비교해 봤다. 20장 가운데 14장의 정답이 달라졌다. 나머지 6장에는 골프공이 보이지 않았거나 화면 밖에 있었다.

⚠️ 첫 이미지 10~20장은 반드시 상자를 겹쳐 그려 눈으로 본다. 1만 장을 만든 뒤에 발견하면 전부 다시 만들어야 한다.

## 3. 상자 크기가 맞는지 계산으로 확인한다

공의 실제 크기와 거리를 알면 화면 속 크기를 계산할 수 있다. 카메라의 초점거리를 픽셀로 나타낸 값이 533이고 공의 지름이 0.12 m라면 식은 이렇다.

```text
상자 폭(px) ≈ 533 × 0.12 ÷ 거리(m)
거리 1.18 m → 약 54 px
```

![공이 멀어지면 상자도 작아진다. 거리가 두 배면 폭은 절반이다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/diagram-distance.svg)

*공이 멀어지면 상자도 작아진다. 거리가 두 배면 폭은 절반이다*

실제 상자는 58 px이었다. 공이 화면 가장자리에 있으면 조금 늘어나 보이므로 몇 픽셀 차이는 자연스럽다. 계산이 54인데 상자가 110이라면 카메라 설정이나 공 크기가 잘못된 것이다.

이 식은 다음 절에도 쓰인다. **거리가 곧 난이도**라는 뜻이기 때문이다. 4 m 떨어진 공은 16 px밖에 되지 않는다.

## 4. 장수가 아니라 분포를 본다

### 100장이 골고루 들어 있나

바닥, 조명, 공의 색과 위치, 사람, 장난감을 무작위로 바꿔 100장을 만들었다.

![무작위로 만든 이미지 가운데 일부. 바닥·조명·방해물이 이미지마다 다르다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/image-05-variety.webp)

*무작위로 만든 이미지 가운데 일부. 바닥·조명·방해물이 이미지마다 다르다*

눈으로 보면 충분히 다양하다. 그런데 바닥에 놓은 공 115개를 거리별로 세어 보니 한쪽으로 쏠려 있었다.

| 공까지의 거리 | 개수 | 비율 |
|---|---|---|
| 1 m보다 가까움 | 76 | 66% |
| 1~2 m | 30 | 26% |
| 2~3 m | 9 | 8% |

놓은 공은 115개인데 정답 상자는 109개였다. 가구에 가리거나 화면 밖으로 나간 공에는 상자가 생기지 않는다. 그래서 **놓은 수와 보이는 수를 따로** 센다.

두 조건을 겹쳐 보면 빈칸이 더 잘 드러난다. "멀고 어두운" 공은 한 개도 없었다. 거리만 세거나 밝기만 세면 이 구멍은 보이지 않는다.

### 모자란 곳만 채운다

전체를 다시 만들 필요는 없다. 2~3 m 거리만 골라 100장을 더 만들었더니 놓인 먼 공이 9개에서 129개로 늘었다. 다만 전체 정답 상자는 109개에서 178개로 69개만 늘었다. 먼 공일수록 가려지는 일이 많기 때문이다. 이때 시드를 새 값으로 바꾸고 폴더도 따로 둔다. 같은 시드를 쓰면 비슷한 장면이 되풀이된다.

```text
100장 만들기 → 거리·밝기별로 세기 → 빈칸 찾기 → 그 조건만 추가 → 다시 세기
```

## 5. 같은 이미지를 다시 만들 수 있나

### 시드는 주사위 순서를 적어 둔 것이다

무작위라고 해도 시드가 같으면 같은 순서로 값이 나온다. 시드 7로 만든 100장 가운데 57번만 다시 만들었더니 정답까지 똑같았다. 덕분에 이상한 이미지 한 장을 발견해도 전체를 다시 돌리지 않고 그 장만 조사할 수 있다.

조건이 하나 있다. 공, 조명, 카메라가 **각자의 난수**를 써야 한다. 난수 하나를 돌려 쓰면, 장난감 하나를 더 넣는 순간 그 뒤의 모든 값이 밀려 전혀 다른 이미지가 된다.

### 오타는 오류를 내지 않는다

램프를 켤 확률을 설정했는데 100장 내내 램프가 한 번도 켜지지 않았다. 설정 파일에는 `lamp_on_probability`라고 적었고 코드는 `lamp_on_prob`를 찾고 있었다. 이름을 못 찾은 코드는 확률을 0으로 두고 조용히 넘어갔다. 고치고 나니 100장 가운데 52장에서 켜졌다.

통계표가 "한 번도 나오지 않은 값"을 알려 줬기에 찾을 수 있었다. 새 설정을 넣었다면 이미지가 아니라 **그 값이 실제로 몇 번 쓰였는지**부터 센다.

## 6. 쌍둥이 이미지를 갈라놓지 않는다

같은 배치를 조명만 바꿔 한 번 더 찍으면 데이터가 두 배가 된다. 좋은 방법이지만 나눌 때 조심해야 한다. 1번의 어두운 판은 학습용에, 밝은 판은 검증용에 들어가면 모델은 이미 본 배치로 시험을 본다.

![카드 숫자가 같으면 같은 배치다. 어두운 카드와 밝은 카드는 조명만 다르다](https://www.sssrobotics.com/images/articles/synthetic-dataset-quality-check-seed-leakage/diagram-leak.svg)

*카드 숫자가 같으면 같은 배치다. 어두운 카드와 밝은 카드는 조명만 다르다*

200장을 두 가지 방법으로 나눠 봤다.

| 나누는 단위 | 학습용 | 검증용 | 양쪽에 겹친 배치 |
|---|---|---|---|
| 이미지 | 167장 | 33장 | 27개 |
| 배치 | 166장 | 34장 | 0개 |

장수는 거의 같다. 숫자만 보면 어느 쪽이 잘못됐는지 알 수 없으므로 겹치는 배치 수를 따로 세야 한다. [19일차](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)에 주행 영상을 에피소드 단위로 나눈 것과 같은 원리다.

## 7. 직접 따라가기: 실습 로드맵

### 전체 흐름

```text
로봇과 카메라 준비 → 20장 시험 생성 → 상자 확인 → 100장 생성 → 분포 세기 → 모자란 조건 추가 → 배치 단위로 나누기
```

### 필요 환경

- OS·GPU: Ubuntu 24.04, Isaac Sim 5.1, NVIDIA RTX GPU(12GB에서 실습했다)
- 에셋: 이름표를 붙일 수 있는 물체와 방 장면. Isaac Sim 공개 에셋으로도 같은 순서를 따라 할 수 있다.
- 형식: 정답은 COCO로 저장했다. 상자는 `[왼쪽 x, 위쪽 y, 폭, 높이]` 순서다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 로봇 | 불러와 재생하고 자세를 본다. | 처지지 않고 선다. |
| 2 | 시험 생성 | 20장을 만들고 상자를 겹쳐 그린다. | 보이는 공마다 상자가 있다. |
| 3 | 크기 | 한 장을 골라 식으로 폭을 계산한다. | 실제 상자와 몇 픽셀 차이다. |
| 4 | 본 생성 | 시드를 정해 100장을 만든다. | 57번만 다시 만들어도 정답이 같다. |
| 5 | 분포 | 거리와 밝기를 겹쳐 센다. | 빈칸이 어디인지 말할 수 있다. |
| 6 | 나누기 | 배치 단위로 나눈다. | 겹친 배치가 0개다. |

⚠️ 스크립트로 이미지를 만들기 전에 Isaac Sim 창을 닫는다. 둘을 함께 켜면 그래픽 메모리가 모자랄 수 있다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 |
|---|---|
| COCO 파일을 읽어 상자를 이미지에 그리는 스크립트 | 상자 값을 폭·높이로 읽는지, 오른쪽 아래 좌표로 착각하지 않는지 |
| 거리와 밝기를 표로 세는 스크립트 | 0개인 칸도 빠뜨리지 않고 보여 주는지 |
| 설정 파일에 모르는 이름이 있으면 멈추는 검사 | 경고가 아니라 오류로 끝나는지 |

## 8. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 의미 이름표(semantic label) | 물체가 무엇인지 알려 정답을 만들게 하는 표시다. |
| 분포(coverage) | 거리·밝기 같은 조건이 얼마나 골고루 들어 있는지다. |
| 시드(seed) | 무작위 값이 나오는 순서를 고정하는 숫자다. |
| 데이터 누수(leakage) | 시험에 쓸 내용이 학습에 섞여 점수가 부풀려지는 일이다. |
| 구동 방식(drive type) | 관절의 강성 숫자를 힘으로 볼지 가속으로 볼지 정하는 설정이다. |

### 스스로 점검하기

<details>
<summary>화면에 공이 보이는데 정답 상자가 없다. 가장 먼저 무엇을 볼까?</summary>

그 물체에 이름표가 있는지 본다. 이름표가 없으면 오류 없이 정답에서 빠진다.

</details>

<details>
<summary>공이 2.36 m 떨어져 있으면 상자 폭은 얼마쯤일까?</summary>

533 × 0.12 ÷ 2.36으로 약 27 px이다. 1.18 m일 때의 절반이다.

</details>

<details>
<summary>먼 공이 모자랄 때 전체를 1,000장으로 늘리면 해결될까?</summary>

비율이 그대로라 나아지는 속도가 느리다. 모자란 거리만 골라 만드는 편이 적은 장수로 빈칸을 채운다.

</details>

<details>
<summary>학습용과 검증용의 장수 비율이 맞으면 잘 나눈 것일까?</summary>

아니다. 같은 배치가 양쪽에 들어갔는지 따로 확인해야 한다.

</details>

## 9. 다음 글

다음 글에서는 이렇게 점검한 영상의 겉모습을 실제에 가깝게 바꾼다. 그러면서도 정답 상자를 그대로 쓰는 방법을 다룬다.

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

23. 합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수 (이 글)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA Isaac Sim 5.1 — Synthetic Data Recorder](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/replicator_tutorials/tutorial_replicator_recorder.html)
- [NVIDIA Isaac Sim 5.1 — Replicator Writers](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/py/source/extensions/isaacsim.replicator.writers/docs/index.html)
- [COCO 데이터 형식 설명](https://raw.githubusercontent.com/cocodataset/cocodataset.github.io/master/dataset/format-data.htm)
