<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7818c88b1e530aea203ae -->

# MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별

> - **날짜 :** 2026-12-17
> - **내용 :** Isaac Sim의 MobilityGen으로 창고에서 로봇 순찰 주행을 만들고, 로봇 움직임과 카메라·센서 기록을 저장한 뒤 검사·선별해 학습용 데이터셋으로 만드는 과정을 설명한다. 합성 데이터의 장점과 한계, 데이터 품질 기준, 학습·평가 데이터를 나누는 방법을 초보자 눈높이로 정리한다.

학습일: 2026-12-17

---

## 요약

- 자율주행 로봇을 학습시키려면 "어떻게 움직였고 그때 무엇이 보였는지"를 담은 주행 데이터가 많이 필요하다. 실제 창고에서 모으기는 비싸고 느리므로, 시뮬레이터에서 만든다.
- MobilityGen은 Isaac Sim에서 이동로봇의 주행을 만들고, 그 주행에 맞춰 카메라·센서 데이터를 기록하는 도구 모음이다. 사람이 직접 조종하거나, 무작위 경로로 자동 주행시킬 수 있다.
- 기록 파일이 생겼다고 데이터가 쓸 만한 것은 아니다. 프레임을 직접 재생해 보고, 통계를 내고, 품질 기준으로 골라내야 한다. 원본은 지우지 않고 그대로 둔다.
- 연속된 영상 프레임을 무작위로 학습·평가에 나누면 거의 같은 장면이 양쪽에 들어가 성능이 부풀려진다. 주행(에피소드) 단위로 나눈다.

**English summary:** This note uses MobilityGen in Isaac Sim to generate warehouse patrol data for mobile robots. It covers building an occupancy map, recording trajectories by teleoperation or automated random paths, replaying recordings to render camera and sensor data, inspecting and curating episodes against quality rules without deleting the originals, and splitting train and test data by episode to avoid leakage.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다.*

## 이 글을 읽는 순서

18일차에는 이동·도킹·집기를 하나의 미션으로 묶었다. 그 미션의 이동 부분을 더 똑똑하게 만들려면, 예컨대 영상만 보고 장애물을 피하는 모델을 학습하려면 데이터가 필요하다. 19일차는 그 데이터를 시뮬레이터에서 만드는 날이다. 7일차에 Replicator로 인식용 사진을 만들었다면, 이번에는 "움직임과 그때의 관측"을 함께 담은 주행 데이터를 만든다.

1~2절에서 주행 데이터가 무엇이고 어떤 순서로 만드는지 보고, 3~5절에서 지도·주행 방식·기록을 살핀다. 6~7절은 기록 내용을 읽고 재생해 확인하는 법, 8~9절은 품질 선별과 학습으로 넘기는 법이다. 10절의 실습 로드맵으로 마무리한다.

## 1. 주행 데이터는 "움직임 + 그때의 관측"이다

### 무엇이 들어 있나

주행 데이터(motion data)는 시간에 따라 로봇이 받은 명령, 실제 위치 변화, 그 순간 센서가 본 것을 함께 담는다.

| 들어가는 것 | 예 |
|---|---|
| 시각 | 각 기록의 타임스탬프 |
| 명령 | 전진 속도, 회전 속도 |
| 상태 | 로봇 위치·방향, 관절 상태 |
| 관측 | 카메라 영상, 깊이, 물체 구분(segmentation) |
| 정보 | 어떤 장면·시나리오·설정으로 만들었는지 |

이런 데이터가 있으면 "이 장면이 보일 때 이렇게 움직였다"를 모델에게 가르칠 수 있다. 9일차에 본 모방학습이 이런 데이터를 쓴다.

### 실제 데이터가 아니라 합성 데이터다

MobilityGen이 만드는 데이터는 실제 창고에서 찍은 것이 아니라, 가상 장면과 가상 센서로 만든 합성 데이터(synthetic data)다. 원하는 만큼 많이, 위험한 상황까지 안전하게 만들 수 있다는 장점이 있지만, 가상 장면과 센서 모델이 현실과 다른 만큼 차이(7·12일차의 현실 차이)도 함께 들어간다.

## 2. 데이터를 만드는 순서

```mermaid
flowchart LR
    A["창고 장면·지도"] --> B["주행 방식 정하기"]
    B --> C["주행 기록"]
    C --> D["센서 렌더링 재생"]
    D --> E["읽기·통계·품질 검사"]
    E --> F["선별한 데이터셋"]
    F --> G["학습·평가"]
```

| 단계 | 결과물 |
|---|---|
| 장면·지도 | 창고 USD 장면과 점유 격자 지도 |
| 주행 방식 | 로봇 종류, 조종 방식, 경로·속도 범위 |
| 기록 | 주행(에피소드)별 명령·위치 기록 |
| 센서 렌더링 | 기록한 주행을 다시 재생하며 얻은 카메라·센서 데이터 |
| 검사·통계 | 누락·이상값·분포 확인 결과 |
| 선별 | 품질 기준을 통과한 에피소드 목록 |
| 학습 | 선별 데이터로 학습한 모델과 평가 결과 |

### 왜 기록과 센서 렌더링을 나누나

MobilityGen은 먼저 로봇의 움직임만 가볍게 기록하고, 카메라 영상 같은 무거운 센서 데이터는 나중에 그 기록을 다시 재생하면서 만든다. 공식 문서도 기록한 주행을 Isaac Sim에 포함된 replay_directory.py 스크립트로 재생해 센서 데이터를 만든다. 이렇게 나누면 주행은 빠르게 많이 만들고, 센서 설정(해상도, 카메라 종류)은 나중에 바꿔 다시 렌더링할 수 있다.

![먼저 위치만 기록하고, 다시 재생하면서 지점마다 카메라 이미지를 만든다.](https://www.sssrobotics.com/images/articles/mobilitygen-warehouse-patrol-dataset/diagram-replay.svg)

*먼저 위치만 기록하고, 다시 재생하면서 지점마다 카메라 이미지를 만든다.*

## 3. 창고 장면과 지도를 맞춘다

### 지도가 필요한 이유

MobilityGen은 로봇이 갈 수 있는 곳과 없는 곳을 알아야 무작위 경로를 만들 때 벽이나 선반을 뚫지 않는다. 그래서 14일차에 본 점유 격자 지도를 먼저 만든다. 공식 튜토리얼은 창고 장면(warehouse_multiple_shelves.usd)을 MobilityGen 창의 Stage 칸에 넣어 시나리오를 만든다.

### 지도와 장면이 맞는지 확인

| 확인할 것 | 어긋나면 |
|---|---|
| 지도 원점·축 방향 | 로봇이 지도상으로는 통로인데 실제로는 선반 속을 달린다. |
| 해상도 | 좁은 통로가 지도에서 막히거나, 막힌 곳이 뚫려 보인다. |
| 높이 범위 | 로봇 센서가 못 보는 높이의 물체가 장애물로 들어가거나 빠진다. |

지도 시각화와 시뮬레이터 화면을 나란히 놓고, 시작 위치와 선반 위치가 맞는지 직접 본다. 지도가 틀리면 그 위에서 만든 모든 주행 데이터에 틀린 주행이 섞인다.

![지도의 원점이 밀리면 지도에서는 통로인 길이 실제로는 선반과 겹친다.](https://www.sssrobotics.com/images/articles/mobilitygen-warehouse-patrol-dataset/diagram-map.svg)

*지도의 원점이 밀리면 지도에서는 통로인 길이 실제로는 선반과 겹친다.*

## 4. 주행 방식: 직접 조종 또는 자동 주행

### 두 가지 방식

| 방식 | 하는 법 | 좋은 점 | 아쉬운 점 |
|---|---|---|---|
| 직접 조종(teleoperation) | 키보드·게임패드로 사람이 운전 | 사람다운 자연스러운 주행 | 많이 만들기 어렵다. |
| 자동 주행 | 무작위 가속, 무작위 경로 따라가기 | 사람 없이 대량 생성 | 비현실적인 움직임이 섞일 수 있다. |

공식 문서는 자동 방식으로 무작위 가속(Random Accelerations)과 무작위 경로 따라가기(Random Path Following)를 제공하고, 튜토리얼에서는 H1 로봇을 키보드로 조종해 주행을 기록한다. 수업에서는 휴머노이드 H1 조종 기록과 Carter의 자동 기록을 함께 다뤘다.

![MobilityGen으로 창고를 달리는 Carter. 오른쪽 아래 지도에 지나갈 경로가 초록 선으로 보인다.](https://www.sssrobotics.com/images/articles/mobilitygen-warehouse-patrol-dataset/image-01-carter.webp)

*MobilityGen으로 창고를 달리는 Carter. 오른쪽 아래 지도에 지나갈 경로가 초록 선으로 보인다.*

### 순찰 시나리오와 다양성

"창고 순찰"을 만들 때는 거쳐 갈 지점(waypoint) 순서, 시작 위치, 속도 범위, 멈추는 구간, 회전 동작을 정한다. 한 가지 경로를 한 가지 속도로만 기록하면 모델은 그 조건만 배운다. 경로·시작 위치·속도·장애물 배치를 바꿔 여러 조건을 넣되, 로봇이 실제로 낼 수 없는 속도나 회전처럼 물리적으로 말이 안 되는 변화는 넣지 않는다.

![같은 창고를 네 발 로봇 Spot으로 바꿔 조명이 어두운 조건에서 주행한 장면.](https://www.sssrobotics.com/images/articles/mobilitygen-warehouse-patrol-dataset/image-02-spot.webp)

*같은 창고를 네 발 로봇 Spot으로 바꿔 조명이 어두운 조건에서 주행한 장면.*

## 5. 기록을 시작한다

### 기록 전 확인할 것

- MobilityGen UI 익스텐션이 켜져 있는가. 공식 문서에 따르면 Window > Extensions에서 MobilityGen UI를 찾아 켜면 MobilityGen 창과 지도 표시 창 두 개가 열린다.
- 저장 폴더가 어디인가. 기존 기록 위에 덮어쓰지 않도록 시험마다 새 폴더나 실행 번호를 쓴다.
- 여러 GPU가 있는 PC라면 시작 옵션을 확인한다. 최신 문서는 MobilityGen을 쓸 때 다중 GPU 렌더링을 끄고 Isaac Sim을 실행하라고 안내한다.

```bash
./isaac-sim.sh --/renderer/multiGpu/enabled=false
```

### 한 번의 주행 = 한 에피소드

기록은 보통 "시작해서 끝날 때까지 한 번의 주행"을 단위로 저장된다. 이 단위를 에피소드(episode)라고 한다. 나중에 데이터를 고르고 나누는 단위도 이 에피소드다.

## 6. 기록 안에 무엇이 들었는지 읽는다

### 이름을 추측하지 말고 열어 본다

데이터 안의 항목 이름과 배열 모양은 MobilityGen 버전과 설정에 따라 다르다. 추측해서 코드를 짜지 말고, 기록을 읽어 실제 항목 이름과 크기를 출력해 본다.

| 항목 예 | 확인할 점 |
|---|---|
| 시각 | 계속 증가하는지, 센서끼리 시각이 맞는지 |
| 명령·속도 | 단위, 전후·좌우 부호 |
| 위치·방향 | 어느 좌표 기준인지 |
| 카메라 영상 | 해상도, 프레임 수, 빈 프레임 |
| 깊이·물체 구분 | 값 범위, 구분 번호(label)의 뜻 |
| 에피소드 정보 | 시나리오·설정·버전 식별 |

⚠️ 공식 문서에 따르면 Isaac Sim 5.x로 만든 기록은 6.0과 저장 형식이 달라 재생 전에 변환해야 한다. 버전을 올렸다면 기록 형식부터 확인한다.

## 7. 재생해서 눈으로 확인한다

### 파일이 있다 ≠ 데이터가 맞다

기록 파일이 생겼다고 그 안의 센서 데이터가 쓸 만하다는 보장은 없다. 카메라가 엉뚱한 곳을 보고 있거나, 프레임이 빠져 있거나, 로봇이 순간이동한 기록이 섞여 있을 수 있다. 실제로 재생해서 본다.

| 검사 | 찾을 수 있는 문제 |
|---|---|
| 연속 프레임 재생 | 중복·건너뜀·카메라 흔들림 |
| 경로를 영상 위에 겹쳐 보기 | 기록된 경로와 보이는 장면이 맞지 않음 |
| 깊이·물체 구분 보기 | 값 범위, 구분 번호 오류 |
| 위치 그래프 그리기 | 순간이동, 중간에 멈춘 채 기록 |
| 명령과 실제 이동 비교 | 부호 반대, 속도 추종 문제 |

화면에 영상이 나온다는 것만 보지 말고, 영상 속 움직임과 기록된 로봇 이동이 시간상 맞는지 본다.

## 8. 통계를 내고 품질로 골라낸다

### 통계로 전체를 본다

에피소드 수, 프레임 수, 주행 거리, 속도 분포, 회전 비율 같은 통계를 내면 데이터가 한쪽으로 치우쳤는지 알 수 있다. 예를 들어 직진만 90%라면 회전 상황을 거의 배우지 못한다.

### 품질 기준 예

- 파일을 열 수 있고 필요한 센서 항목이 모두 있다.
- 시각과 위치 값이 정상 범위 안에 있다.
- 경로가 창고 통로와 목표 구역을 지난다.
- 센서 프레임이 정해진 비율 이상 빠지지 않았다.
- 성공·실패나 시나리오 정보가 구분되어 있다.

기준은 만들려는 모델에 맞춰 정한다. 오래 달린 에피소드가 무조건 좋은 것은 아니다. 멈추기, 장애물 피하기, 조명이 바뀌는 장면도 꼭 필요한 학습 사례다.

### 원본은 지우지 않는다

선별은 원본을 지우는 작업이 아니다. 원본은 그대로 두고, 쓸 에피소드 목록(또는 별도 복사본)을 만든다. 나중에 기준을 바꾸고 싶을 때 원본이 없으면 처음부터 다시 만들어야 한다. 어떤 기준으로 무엇을 뺐는지도 기록한다.

## 9. 학습으로 넘기기: 데이터 나누기를 조심한다

### 학습·검증·평가로 나눈다

모델을 학습할 데이터와, 학습이 잘됐는지 확인할 데이터는 달라야 한다. 같은 데이터로 확인하면 외운 것인지 배운 것인지 알 수 없다.

### 연속 프레임은 무작위로 나누면 안 된다

주행 영상의 이웃 프레임은 거의 똑같다. 프레임을 무작위로 섞어 학습용과 평가용으로 나누면, 평가용 프레임과 거의 같은 프레임이 학습용에 들어간다. 모델은 실제로 새 장면을 못 다뤄도 평가 점수가 높게 나온다. 이것을 데이터 누수(data leakage)라고 한다.

```mermaid
flowchart TB
    A["에피소드 1·2·3·4·5"] --> B["학습: 에피소드 1·2·3"]
    A --> C["검증: 에피소드 4"]
    A --> D["평가: 에피소드 5"]
```

그래서 에피소드(또는 시나리오) 단위로 나눈다. 한 에피소드의 프레임은 모두 한쪽에만 들어간다.

### 새 조건에서 평가한다

평가는 학습에 쓰지 않은 조명, 경로, 장애물 조건에서 한다. 데이터를 만든 가상 장면과 센서 모델의 버릇이 평가 데이터에도 그대로 있으면, 현실 성능을 과장하게 된다. 가능하면 실제 영상으로도 확인한다.

### 다시 만들 수 있게 기록한다

| 기록할 것 | 이유 |
|---|---|
| Isaac Sim·MobilityGen 버전 | 실행 환경을 특정한다. |
| 장면·지도 버전 | 어떤 창고였는지 남긴다. |
| 주행 방식·무작위 시드 | 같은 주행을 다시 만든다. |
| 저장 폴더·파일 목록 | 데이터를 찾는다. |
| 선별 기준·제외 이유 | 같은 데이터셋을 다시 만든다. |
| 데이터 나누기 기준 | 모델끼리 공정하게 비교한다. |

## 10. 직접 따라가기: 실습 로드맵

### 전체 흐름

```mermaid
flowchart TD
    A["창고 장면 열기"] --> B["점유 격자 지도 생성"]
    B --> C["MobilityGen UI 켜기"]
    C --> D["직접 조종으로 짧게 기록"]
    D --> E["자동 주행으로 여러 개 기록"]
    E --> F["재생해 센서 데이터 렌더링"]
    F --> G["읽기·재생 검사"]
    G --> H["통계·선별·에피소드 단위 분할"]
```

### 필요 환경

- OS·GPU: Ubuntu와 NVIDIA RTX GPU. 이 과정은 Ubuntu 24.04, Isaac Sim 5.1을 기준으로 했다.
- 장면: Isaac Sim 공식 MobilityGen 튜토리얼의 창고 장면(warehouse_multiple_shelves.usd).
- 로봇: 공식 튜토리얼의 로봇(H1, Carter 등). 다른 로봇을 쓰려면 공식 문서의 로봇 추가 방법을 따른다.
- 저장 공간: 영상 데이터는 용량이 크므로 여유 공간을 넉넉히 둔다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 지도 | Occupancy Map 생성 후 장면과 비교 | 지도의 선반·통로가 장면과 겹친다. |
| 2 | 도구 켜기 | Window > Extensions에서 MobilityGen UI 켜기 | MobilityGen 창과 지도 창이 열린다. |
| 3 | 첫 기록 | 키보드로 짧은 주행 기록 | 새 폴더에 에피소드 기록이 생긴다. |
| 4 | 대량 기록 | 자동 주행으로 조건 바꿔 여러 에피소드 | 에피소드마다 경로·속도가 다르다. |
| 5 | 센서 렌더링 | `replay_directory.py`로 재생 | 에피소드별 카메라·깊이 데이터가 생긴다. |
| 6 | 검사·선별 | 항목 출력, 재생 확인, 통계, 기준 적용 | 선별 목록과 제외 이유가 기록된다. |
| 7 | 분할 | 에피소드 단위로 학습·검증·평가 나누기 | 한 에피소드가 한쪽에만 들어 있다. |

⚠️ 1단계 지도가 틀리면 이후 모든 데이터가 틀린다. 지도와 장면을 꼭 겹쳐 본다.

⚠️ 원본 기록 폴더는 선별·변환 작업 중에도 수정하지 않는다.

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 | 결과 예시 |
|---|---|---|
| 기록 폴더를 읽어 항목 이름·배열 크기·프레임 수를 출력하는 스크립트 | 내 MobilityGen 버전 형식인지 | 에피소드별 항목 목록과 프레임 수 표 |
| 에피소드별 주행 거리·속도·회전 비율 통계와 그래프 | 단위(m, rad)가 맞는지 | 속도 분포 히스토그램, 회전 비율 |
| 품질 기준으로 에피소드를 고르고 에피소드 단위로 나누는 스크립트 | 원본을 건드리지 않는지, 같은 에피소드가 양쪽에 없는지 | 학습·검증·평가 에피소드 목록 파일 |

막히면 AI에게 "지금 단계 + OS·Isaac Sim 버전 + 실행한 명령 + 에러 메시지 전문"을 함께 주고 물어본다.

## 11. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 합성 데이터 vs 실제 데이터 | 합성 데이터는 가상 장면·센서로 만든 것이라 현실과의 차이가 함께 들어 있다. |
| 주행 기록 vs 센서 렌더링 | 먼저 움직임을 가볍게 기록하고, 센서 데이터는 나중에 재생하며 만든다. |
| 직접 조종 vs 자동 주행 | 자연스러움과 대량 생성 사이의 선택이다. |
| 파일 생성 vs 데이터 확인 | 파일이 있어도 재생해 봐야 내용이 맞는지 안다. |
| 선별 vs 삭제 | 선별은 쓸 목록을 만드는 것이고, 원본은 그대로 둔다. |
| 프레임 단위 분할 vs 에피소드 단위 분할 | 프레임 단위는 누수로 점수가 부풀고, 에피소드 단위가 공정하다. |
| 평가 점수 vs 현실 성능 | 같은 가상 환경의 점수는 현실 성능을 과장할 수 있다. |

## 12. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 주행 데이터(motion data) | 시간에 따른 명령·위치·센서 관측을 함께 담은 데이터다. |
| 합성 데이터(synthetic data) | 가상 장면과 가상 센서로 만든 데이터다. |
| MobilityGen | Isaac Sim에서 이동로봇 주행을 만들고 센서 데이터를 기록하는 도구 모음이다. |
| 에피소드(episode) | 시작부터 끝까지 한 번의 주행 기록 단위다. |
| 직접 조종(teleoperation) | 사람이 키보드·게임패드로 로봇을 운전하는 방식이다. |
| 경유 지점(waypoint) | 순찰 경로에서 차례로 지나갈 지점이다. |
| 센서 렌더링 재생 | 기록한 주행을 다시 재생하며 카메라·센서 데이터를 만드는 일이다. |
| 데이터 선별(curation) | 품질 기준으로 쓸 데이터를 고르는 일로, 원본은 보존한다. |
| 데이터 누수(data leakage) | 평가 데이터와 거의 같은 데이터가 학습에 들어가 점수가 부풀려지는 문제다. |
| 무작위 시드(seed) | 무작위 생성을 똑같이 다시 만들기 위한 시작 값이다. |

### 스스로 점검하기

<details>
<summary>MobilityGen 데이터는 실제 창고에서 모은 데이터인가?</summary>

아니다. 가상 창고 장면과 가상 센서로 만든 합성 데이터다. 많이·안전하게 만들 수 있지만 현실과의 차이가 함께 들어 있다.

</details>

<details>
<summary>주행 기록과 센서 렌더링을 나누면 무엇이 좋은가?</summary>

움직임은 가볍게 빨리 많이 기록하고, 카메라 같은 무거운 센서 데이터는 나중에 설정을 바꿔 가며 다시 렌더링할 수 있다.

</details>

<details>
<summary>지도와 창고 장면이 맞는지 왜 먼저 확인해야 하는가?</summary>

지도가 틀리면 자동 주행 경로가 선반을 뚫거나 통로를 피해, 그 위에서 만든 모든 데이터에 틀린 주행이 섞인다.

</details>

<details>
<summary>기록 파일을 여는 것뿐 아니라 프레임을 재생해 봐야 하는 이유는?</summary>

파일이 있어도 카메라 방향, 프레임 누락, 순간이동, 명령과 이동의 불일치 같은 문제는 재생해야 보인다.

</details>

<details>
<summary>연속 영상 프레임을 무작위로 학습·평가에 나누면 어떤 문제가 생기는가?</summary>

이웃 프레임이 거의 같아서 평가 장면과 비슷한 장면이 학습에 들어간다. 새 장면을 못 다뤄도 평가 점수가 높게 나오는 데이터 누수가 생긴다.

</details>

<details>
<summary>선별할 때 원본 기록을 지우지 않는 이유는?</summary>

나중에 선별 기준을 바꾸거나 다른 용도로 쓰고 싶을 때 원본이 있어야 다시 고를 수 있다. 지우면 처음부터 다시 만들어야 한다.

</details>

## 13. 다음 글

20일차는 4주 과정의 마지막 날이다. Kit 앱 안에서 창고 디지털 트윈을 만든다. OpenUSD 장면을 조립하고, 물리·컨베이어·로봇 미션을 연결해, 현실의 창고를 가상에서 검토하고 시험할 수 있는 앱으로 구성한다.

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
19. MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별 (이 글)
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

- [NVIDIA Isaac Sim 5.1 — Data Generation with MobilityGen](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/synthetic_data_generation/tutorial_replicator_mobility_gen.html)
- [NVIDIA Isaac Sim 6.2 — Data Generation with MobilityGen (최신판)](https://docs.isaacsim.omniverse.nvidia.com/6.2.0/synthetic_data_generation/tutorial_replicator_mobility_gen.html)
- [NVIDIA Isaac Sim 5.1 공식 문서](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/index.html)
