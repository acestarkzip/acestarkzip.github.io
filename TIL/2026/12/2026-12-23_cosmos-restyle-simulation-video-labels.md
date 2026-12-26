# Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로

> - **날짜 :** 2026-12-23
> - **내용 :** NVIDIA Cosmos로 시뮬레이션 영상의 재질과 조명을 실제에 가깝게 바꾸면서 정답 상자를 다시 쓰는 방법을 설명한다. 문장만으로 만든 영상의 한계, 윤곽선을 함께 넣는 이유, 상자가 어긋난 원인을 찾아 고치는 순서를 입문자 눈높이로 정리한다.

학습일: 2026-12-23

---

## 요약

- 시뮬레이션 화면은 실제 사진보다 깔끔하다. Cosmos는 물체의 움직임은 두고 재질·조명·배경을 실제에 가깝게 바꿔 이 차이를 줄이는 데 쓴다.
- 문장만으로 만든 영상은 그럴듯하지만 정답이 없다. 로봇팔이 하나 늘거나 들고 있던 물체가 사라지기도 해서, 학습용 정답을 붙일 수 없다.
- 시뮬레이션 영상의 윤곽선을 함께 넣으면 물체가 제자리에 남는다. 그래서 시뮬레이터가 적어 둔 정답 상자를 다시 쓸 수 있다.
- 그래도 전부 확인해야 한다. 공 상자 23개 가운데 4개가 어긋났고, 원인은 문장에 적지 않은 골프공이었다.

**English summary:** This note uses NVIDIA Cosmos to restyle simulation video while reusing the labels from the simulator. It compares text-only generation, which has no ground truth and can break object permanence, with edge-guided transfer, which keeps objects in place. It then audits the boxes, traces failures to an object missing from the prompt, and explains the control guidance setting. Numbers come from lecture demonstrations.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다. 본문의 수치와 시간은 강의 시연 기록이며, 그래픽카드와 설정에 따라 달라진다.*

## 이 글을 읽는 순서

[23일차](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)에 정답이 붙은 합성 이미지를 만들었다. 이번에는 그 영상의 **겉모습만** 바꾼다. 왜 시뮬레이션과 실제가 다른지는 [7일차](https://www.sssrobotics.com/archive/hil-sdg-domain-gap/)와 [12일차](https://www.sssrobotics.com/archive/reality-gap-system-identification-sim-to-real/)에 다뤘으므로 다시 설명하지 않는다.

1~2절에서 Cosmos가 하는 일과 문장만으로 만들 때의 한계를 본다. 3~5절이 핵심이다. 윤곽선을 넣어 바꾸고, 정답 상자가 여전히 맞는지 세고, 틀린 것을 고친다.

## 1. Cosmos는 무엇을 바꾸는가

Cosmos는 NVIDIA가 공개한 영상 생성 모델 묶음이다. 여기서는 그중 Cosmos 3 Nano를 썼다. 23일차에 쓴 무작위화와는 바꾸는 층이 다르다.

| 방법 | 바꾸는 것 | 장점 | 조심할 점 |
|---|---|---|---|
| 시뮬레이터 안의 무작위화 | 배치·조명·카메라·색 | 빠르고 정답이 늘 정확하다. | 화면은 여전히 시뮬레이션답다. |
| Cosmos로 바꾸기 | 재질·빛·배경의 느낌 | 실제 촬영에 가까운 화면이 된다. | 느리고, 정답이 맞는지 다시 봐야 한다. |

둘은 경쟁하지 않는다. 배치는 시뮬레이터에서 다양하게 만들고, 그중 일부의 겉모습을 Cosmos로 바꾸는 식으로 이어 쓴다.

💡 그래픽 메모리가 모자라도 해 볼 수 있다. 모델 파일은 약 20GB이지만, 필요한 부분만 그래픽카드로 옮겨 가며 계산하면 12GB 카드에서도 돌아간다. 대신 시간이 든다. 5초 영상 하나에 약 7분이 걸렸다.

## 2. 문장만으로 만들어 본다

### 문장은 네 칸으로 나눠 쓴다

"자동차가 달린다"라고만 쓰면 나머지는 모델이 정한다. 네 칸을 채우면 결과를 다루기 쉬워진다.

| 칸 | 물어볼 것 | 예 |
|---|---|---|
| 물체 | 무엇이 있나? 색과 크기는? | 앞이 오른쪽을 보는 빨간 차 |
| 움직임 | 어디서 어디로 가나? | 화면 오른쪽 밖으로 나갈 때까지 달린다 |
| 장소와 빛 | 어디이고 언제인가? | 비 갠 저녁의 도로 |
| 카메라 | 고정인가, 따라가나? | 고정된 카메라 |

첫 문장에는 차가 어느 쪽을 보는지, 어디까지 가는지가 없었다. 차는 거의 제자리에 머물렀다. 두 가지를 적자 오른쪽으로 달렸다. 대신 차의 모양과 배경까지 함께 바뀌었다.

![위는 처음 문장, 아래는 방향과 끝나는 지점을 적은 문장. 움직임은 나아졌지만 차와 장소도 달라졌다](https://www.sssrobotics.com/images/articles/cosmos-restyle-simulation-video-labels/image-01-car.webp)

*위는 처음 문장, 아래는 방향과 끝나는 지점을 적은 문장. 움직임은 나아졌지만 차와 장소도 달라졌다*

### 그럴듯한 것과 맞는 것은 다르다

로봇팔이 물체를 집는 영상도 문장으로 만들어 봤다. 한 대를 요청했는데 두 대가 나왔고, 들어 올린 물체는 몇 초 뒤 거의 사라졌다.

![문장만으로 만든 영상. 언뜻 자연스럽지만 들어 올린 물체가 남아 있지 않다](https://www.sssrobotics.com/images/articles/cosmos-restyle-simulation-video-labels/image-02-t2v.webp)

*문장만으로 만든 영상. 언뜻 자연스럽지만 들어 올린 물체가 남아 있지 않다*

이 영상으로 "물체가 어디에 있는가"를 가르칠 수는 없다. 물리 계산을 거친 영상이 아니라서 물체가 사라져도 모델은 알지 못한다. 정답을 적어 줄 시뮬레이터도 없다.

⚠️ 모델 설명서도 별도의 물리 시뮬레이터가 들어 있지 않고 시간이 지나며 장면이 어긋날 수 있다고 밝힌다. 발표 자료에 쓸 때도 "생성한 영상"이라고 표시한다.

## 3. 윤곽선을 함께 넣는다

### 시뮬레이터가 남긴 정답에서 출발한다

Isaac Sim은 같은 장면의 색 이미지, 거리, 물체 구분을 함께 저장한다.

![시뮬레이터가 함께 저장하는 세 가지. ①은 74번, ②와 ③은 78번 프레임이라 공의 위치가 조금 다르다](https://www.sssrobotics.com/images/articles/cosmos-restyle-simulation-video-labels/image-03-gt.webp)

*시뮬레이터가 함께 저장하는 세 가지. ①은 74번, ②와 ③은 78번 프레임이라 공의 위치가 조금 다르다*

여기서 윤곽선 영상을 뽑아 문장과 같이 Cosmos에 넣는다. 윤곽선은 "여기에 이런 모양이 있다"는 밑그림이고, 문장은 "이렇게 칠하라"는 주문이다.

![공이 움직이는 자리는 세 화면에서 같다. ①에서 적은 상자를 ③에 그대로 쓴다](https://www.sssrobotics.com/images/articles/cosmos-restyle-simulation-video-labels/diagram-edge.svg)

*공이 움직이는 자리는 세 화면에서 같다. ①에서 적은 상자를 ③에 그대로 쓴다*

공의 자리가 바뀌지 않았으므로 정답 상자를 새로 그릴 필요가 없다. 이것이 문장만으로 만들 때와 가장 큰 차이다.

### 순서

```text
시뮬레이션 영상과 정답 저장 → 윤곽선 뽑기 → 문장 쓰기 → Cosmos로 바꾸기 → 상자 겹쳐 확인
```

121장짜리 영상 하나를 작은 크기(240×432)로 바꾸는 데 약 4분이 걸렸다.

## 4. 상자가 아직 맞는지 센다

바뀐 영상에 원래 상자를 겹쳐 그리고 하나씩 확인했다. 공 상자 23개 가운데 19개에는 공이 제대로 보였다. 나머지 4개는 상자 안에 누런 덩어리가 있었다. 네 개 모두 골프공이었다.

밑그림에는 작은 동그라미가 있었지만 **문장에 골프공 이야기가 없었다**. 모델은 그 동그라미가 무엇인지 몰라 아무렇게나 칠했다. 문장에 한 줄을 더했다.

```text
A white golf ball lies on the mat near the camera.
```

다시 만들자 골프공이 하얗게 나왔고, 어긋난 상자는 1개로 줄었다.

| 확인할 것 | 틀리면 |
|---|---|
| 상자 안에 그 물체가 보이는가 | 그 상자를 학습에서 뺀다. |
| 물체의 종류를 알아볼 수 있는가 | 문장에 물체를 적고 다시 만든다. |
| 상자 밖에 새 물체가 생겼는가 | 정답 없는 공이 되므로 그 영상을 버린다. |

세 번째는 놓치기 쉽다. 모델이 없던 공을 하나 더 그리면, 그 공에는 상자가 없다. 23일차에 본 "이름표 없는 골프공"과 같은 문제가 된다.

⚠️ 색을 정답으로 쓰는 데이터라면 더 조심한다. 문장에 주황색 공이라고 적으면 원래 노란 공도 주황색이 된다. "노란 공"이라는 정답은 더 이상 맞지 않는다.

## 5. 원하는 분위기로 바꾸기

### "밤"이라고만 쓰면 밤이 되지 않는다

같은 윤곽선에 "밤, 작은 전등의 어둑한 빛"을 주문했는데 밝은 방이 나왔다. "창문으로 들어오는 달빛뿐이고 벽은 어둡다"처럼 **유일한 광원과 벽의 밝기**까지 적자 어두워졌다. 장소를 바꿀 때도 바닥, 벽, 뒤쪽 물건을 각각 적는다.

### 윤곽선을 얼마나 지킬까

`control_guidance`는 밑그림을 얼마나 엄격하게 따를지 정하는 값이다.

| 값 | 결과 | 어울리는 때 |
|---|---|---|
| 0.5 | 원래 장면과 다른 모양이 섞인다. | 정답이 필요 없는 분위기 확인 |
| 1.5 (기본) | 모양은 지키고 재질은 바뀐다. | 정답 상자를 다시 쓸 때 |
| 2.5 | 밑그림에 더 엄격하게 맞춘다. | 모양이 원본에서 자꾸 벗어날 때 |

문장은 그대로 두고 이 값만 바꿔 비교한다. 둘을 함께 바꾸면 무엇 때문에 달라졌는지 알 수 없다.

### 로봇팔 영상에 써 본다

작은 로봇팔 SO-101이 시험관을 옮기는 영상에도 같은 방법을 썼다. 팔의 자세와 거치대의 구멍 위치가 유지됐고, 표면은 플라스틱처럼 바뀌었다.

![팔의 자세는 같다. 그런데 바닥에 놓인 시험관의 파란 뚜껑은 오른쪽에서 사라졌다](https://www.sssrobotics.com/images/articles/cosmos-restyle-simulation-video-labels/image-04-so101.webp)

*팔의 자세는 같다. 그런데 바닥에 놓인 시험관의 파란 뚜껑은 오른쪽에서 사라졌다*

자세히 보면 바닥에 놓인 시험관의 파란 뚜껑이 하얗게 바뀌었다. 로봇의 움직임을 배우는 데는 쓸 수 있어도, "파란 뚜껑 시험관을 찾아라"를 가르치는 데는 쓸 수 없다. **무엇을 가르칠 데이터인지**에 따라 합격 기준이 달라진다.

## 6. 직접 따라가기: 실습 로드맵

### 전체 흐름

```text
모델 준비 → 문장만으로 한 편 → 시뮬레이션 영상 저장 → 윤곽선 → 바꾸기 → 상자 세기 → 문장 고치기
```

### 필요 환경

- GPU: 12GB에서 실습했다. 메모리가 적으면 영상 크기를 줄이는 것이 먼저다.
- 저장 공간: 모델 파일만 약 20GB
- 파이썬: Isaac Sim 5.1은 3.11을 쓰므로, Cosmos용 가상환경을 따로 만든다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 한계 알기 | 문장만으로 짧은 영상을 만든다. | 어색한 곳을 두 군데 이상 찾는다. |
| 2 | 원본 | 정답이 붙은 시뮬레이션 영상을 저장한다. | 상자를 겹치면 전부 맞는다. |
| 3 | 밑그림 | 윤곽선 영상을 뽑는다. | 작은 공도 동그라미로 보인다. |
| 4 | 바꾸기 | 보이는 물체를 모두 문장에 적는다. | 원본과 물체 수가 같다. |
| 5 | 검사 | 상자를 겹쳐 맞음과 틀림을 센다. | "몇 개 중 몇 개"로 말할 수 있다. |
| 6 | 비교 | 값 하나만 바꿔 다시 만든다. | 달라진 이유를 한 문장으로 쓴다. |

⚠️ Isaac Sim과 Cosmos를 동시에 켜지 않는다. 영상을 다 저장했으면 Isaac Sim을 끄고 넘어간다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 |
|---|---|
| 영상 한 장면을 보여 주고 보이는 물체를 모두 적은 영어 문장 | 작은 물체가 빠지지 않았는지, 원래 색과 같은지 |
| 원본과 바뀐 영상을 나란히 놓고 상자를 그리는 스크립트 | 두 영상의 장수와 크기가 같은지 |
| 상자마다 맞음·틀림을 기록하는 표 | 버린 상자의 이유도 남기는지 |

## 7. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 자연스러움 vs 정확함 | 보기 좋은 영상도 정답이 틀리면 학습 데이터가 아니다. |
| 위치 vs 색 | 윤곽선은 위치를 지킨다. 색은 지켜 주지 않는다. |
| 새 장면 vs 새 겉모습 | 바꾼 영상은 배치가 원본과 같다. 원본과 함께 묶어 한쪽(학습용이나 검증용)에만 넣는다. |
| 영상이 좋아짐 vs 로봇이 좋아짐 | 실제 성능이 올랐는지는 따로 평가해야 안다. |

## 8. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 세계 모델(world model) | 장면이 시간에 따라 어떻게 변할지 만들어 내는 모델이다. |
| 스타일 바꾸기(transfer) | 원본의 모양을 따라가며 겉모습을 새로 그리는 방식이다. |
| 윤곽선(edge) | 물체의 경계만 남긴 그림으로, 자리를 지키게 하는 밑그림이다. |
| 프롬프트(prompt) | 무엇을 그릴지 적은 문장이다. |
| `control_guidance` | 밑그림을 얼마나 엄격하게 따를지 정하는 값이다. |

### 스스로 점검하기

<details>
<summary>문장만으로 만든 영상에 정답 상자를 붙일 수 없는 이유는?</summary>

물체의 자리를 계산해 적어 준 시뮬레이터가 없기 때문이다. 물체가 사라지거나 늘어나는 일도 있다.

</details>

<details>
<summary>바뀐 영상에서 작은 물체만 뭉개졌다. 무엇부터 고칠까?</summary>

그 물체를 문장에 적었는지 본다. 적었는데도 뭉개지면 윤곽선에 그 물체가 보이는지, 영상 크기가 너무 작은지 확인한다.

</details>

<details>
<summary>원본은 학습용에, 바꾼 영상은 검증용에 넣어도 될까?</summary>

안 된다. 배치가 같으므로 정답을 미리 본 시험이 된다. 같은 원본에서 나온 영상은 한쪽에만 넣는다.

</details>

<details>
<summary>상자 23개 중 1개만 틀렸으면 그대로 써도 될까?</summary>

틀린 상자를 빼거나 그 장면을 버리고 쓴다. 그대로 두면 그 물체를 잘못 가르치게 된다.

</details>

## 9. 다음 글

다음 글에서는 데이터를 만드는 쪽에서 결과를 시험하는 쪽으로 넘어간다. 로봇팔 AI 정책의 성공률을 재고, 그 숫자를 어디까지 믿을지 따진다.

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
24. Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로 (이 글)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA Cosmos3-Nano 모델 설명서 (Hugging Face)](https://huggingface.co/nvidia/Cosmos3-Nano)
- [NVIDIA Cosmos 저장소](https://github.com/nvidia/Cosmos)
