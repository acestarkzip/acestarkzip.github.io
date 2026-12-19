<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7818c88b1e530aea203ae -->

# MobilityGen 창고 순찰 데이터: 장면·주행·센서 기록과 선별

> - **날짜 :** 2026-12-17
> - **내용 :** MobilityGen에서 창고 순찰 모션을 생성하고 주행 상태와 센서 자료를 기록·검사·선별해 학습용 데이터셋으로 만드는 과정을 설명한다.

학습일: 2026-12-17

---

## 요약

- MobilityGen은 Isaac Sim에서 이동로봇의 모션과 센서 데이터를 생성해 자율주행 학습·평가 데이터를 만드는 도구다.
- DLI 자료는 장면과 순찰 경로를 구성하고, 로봇 상태·프레임·이미지를 기록한 뒤 통계·시각화·선별·학습 입력으로 연결한다.
- Occupancy map과 로봇 경로, 센서 렌더링을 함께 검사해야 기록 데이터가 의도한 창고를 표현하는지 알 수 있다.
- 원본 기록을 보존하고 데이터 버전·메타데이터·품질 기준을 관리한다. 한 경로의 데이터만으로 일반화 성능을 주장하지 않는다.

**English summary:** This note follows the DLI MobilityGen workflow for generating warehouse patrol motion and sensor data in Isaac Sim. It covers scene and route setup, recording, dataset inspection, curation, and the handoff to vision training.

*NVIDIA DLI 6 Assembling Digital Twins for Physical AI 업데이트본의 Day 20 자료를 사용자의 4주 일정 Day 19에 대응해 정리했다. 해당 ZIP 업데이트본을 기준으로 삼았다.*

## 이 글을 읽는 순서

DAY 18은 로봇 이동과 도킹, 컵 조작을 미션으로 묶었다. 이제 창고 자율주행을 개선·평가할 학습 자료가 필요하다. MobilityGen의 역할을 이해하고, 순찰 시나리오 구성→기록→데이터 읽기→품질 점검→선별→후속 비전 학습 순서로 읽는다.

## 1. 모션 데이터란

모션 데이터는 로봇의 시간에 따른 이동 명령과 실제 상태 변화를 함께 나타낸다. 이동 명령에는 평면 선속도와 회전속도가 포함될 수 있고, 기록에는 pose, 관절·센서 정보와 이미지가 들어갈 수 있다. 어떤 필드가 저장되는지는 생성 설정과 데이터셋 포맷을 확인한다.

MobilityGen은 가상 장면에서 주행을 생성하고 센서 렌더링과 연결한다. 그 결과는 실제 창고에서 찍은 데이터가 아니라 설정한 가상 장면과 센서 모델에서 만든 합성 자료다.

## 2. 데이터 생성 파이프라인

```mermaid
flowchart LR
    A[USD 창고 장면·지도] --> B[MobilityGen 주행 시나리오]
    B --> C[로봇 상태·카메라 기록]
    C --> D[읽기·통계·품질 검사]
    D --> E[선별 데이터셋]
    E --> F[학습·평가]
```

| 단계 | 핵심 산출물 |
|---|---|
| 장면·지도 | 창고 USD와 occupancy map |
| 주행 설정 | 로봇 종류, 경로, 명령 분포 |
| 기록 | episode별 motion·frame·sensor 데이터 |
| 분석 | 시간 범위·누락·좌표·클래스 통계 |
| 선별 | 품질 기준을 통과한 episode 인덱스 |
| 학습 | 기록 데이터를 소비하는 모델과 평가 결과 |

## 3. 창고 장면과 occupancy map

장면은 선반·통로·교차로·장애물·조명 조건을 정의한다. MobilityGen 주행 경로가 실제로 통과해야 할 영역과 지도 좌표를 정합한다. DLI update ZIP은 Occupancy Map 관련 파이썬 파일과 주행 기록 자료를 제공한다.

지도 격자와 USD world 좌표의 원점·축·해상도 관계를 확인한다. 경로가 지도 밖을 지나거나 선반 collider를 통과하면 이후 데이터에 잘못된 주행이 들어갈 수 있다. 지도 시각화와 시뮬레이터 화면을 나란히 보고 시작·종료 위치 및 회전 방향을 맞춘다.

## 4. 순찰 시나리오와 명령 분포

제공 `patrol_scenario.py`와 blank starter를 비교해 시나리오에서 변경해야 하는 부분을 찾는다. 순찰 waypoint 순서, 시작 자세, 속도 제한, 대기 구간과 회전 동작이 데이터 다양성을 좌우한다.

한 가지 고정 속도와 한 가지 경로만 기록하면 학습 데이터가 제한된 조건을 반복한다. 서로 다른 경로·시작 위치·회전·장애물 조건을 포함할 수 있으나, 생성하는 변동이 장면의 물리 제약을 위반하지 않게 제한한다.

## 5. MobilityGen에서 기록 시작

MobilityGen UI와 제공 스크립트 흐름으로 시뮬레이터를 설정하고 데이터 경로를 정한다. 업데이트본 코드의 기본 출력 경로는 사용자별 홈 디렉터리 아래 `~/nvidia_dli/work/day20/MobilityGenData` 형태로 구성될 수 있다. 제공 스크립트는 `MOBILITY_GEN_DATA` 환경변수로 데이터 경로를 바꿀 수 있으므로 실행 전 실제 경로를 확인한다.

```bash
echo "$MOBILITY_GEN_DATA"
```

경로를 바꿀 때 기존 기록을 덮어쓰지 않도록 새로운 run ID 또는 폴더를 만든다. 자료의 변수명은 제공 코드 기준이며, 설치한 실행 환경에서 같은 경로·권한이 있는지 확인한다.

## 6. 기록 형식과 프레임

데이터 reader로 episode와 frame 정보를 읽고, 어떤 필드가 저장되는지 확인한다. 상태를 읽는 `l1_read_state.py`, dataset 통계와 프레임 관련 실습이 제공된다.

| 필드 예시 | 확인할 점 |
|---|---|
| timestamp | 단조 증가, 센서 간 동기 |
| command / velocity | 단위, 좌우·전후 부호 |
| pose / frame | world·base 좌표계와 변환 |
| camera image | 해상도·frame 수·빈 프레임 |
| depth 또는 segmentation | 값 범위와 label 정의 |
| episode metadata | 시나리오·seed·버전 식별 |

데이터 포맷 안의 이름을 추측해 쓰지 않는다. `reader.py`와 DLI `l1_read_state.py`로 실제 key와 배열 shape를 검사한다.

## 7. 영상과 센서 렌더링 재생

기록 파일이 생성됐다고 센서 데이터가 유효하다는 뜻은 아니다. frame reader나 viewer로 실제 프레임을 재생해 카메라가 로봇에 부착된 위치, 관측 방향, 장애물 가림, 렌더링 타이밍을 확인한다.

| 검사 | 발견할 수 있는 문제 |
|---|---|
| 연속 frame 재생 | 중복·건너뜀·카메라 흔들림 |
| RGB overlay | 경로와 시각 장면 불일치 |
| depth/semantic 확인 | 값 범위·label 매핑 오류 |
| 로봇 pose 그래프 | 기록 중 순간이동·주행 정지 |
| command와 실제 이동 비교 | 명령 부호·속도 추종 문제 |

화면에 이미지가 표시되는지만 보지 말고 센서 frame과 로봇 이동이 시간상 연결되어 있는지 본다.

## 8. Dataset 통계와 품질 선별

제공 `l2_dataset_stats.py` 및 `l6_curate.py`를 따라 frame 수·episode 수·필드 통계를 읽고 품질 조건을 정의한다. 데이터 선별은 원본을 삭제하는 작업이 아니다. 원본은 그대로 두고 사용할 episode 목록 또는 별도 curated copy를 만든다.

품질 규칙 예시:

- 파일을 열 수 있고 필요한 센서 필드가 존재한다.
- timestamp와 pose가 유효 범위 안에 있다.
- 경로가 창고 통로·목표 구역을 포함한다.
- 센서 프레임이 일정 비율 이상 누락되지 않았다.
- 성공/실패 또는 시나리오 메타데이터가 구분된다.

각 규칙은 태스크에 맞춰 정한다. 무조건 오래 주행한 episode가 학습에 좋은 것은 아니다. 정지, 장애물 회피, 조명·시야 변화도 필요한 학습 사례일 수 있다.

## 9. 학습으로 넘기는 handoff

DLI update 자료에는 이미지로 장애물을 인식하는 학습 스크립트(`l7_train_vision.py`)가 포함되어 있다. 학습 전에 label 생성 근거, train/validation 분리 기준, 데이터 누수 위험을 확인한다. 연속 frame을 무작위로 나누면 거의 같은 장면이 양쪽에 들어가 평가가 과대 추정될 수 있으므로 episode 또는 시나리오 단위 분리를 고려한다.

학습 결과는 새로운 조명·경로·장애물 조건에서 평가한다. 데이터 생성에 사용된 USD와 센서 모델의 편향이 테스트에도 그대로 남아 있으면 현실 성능을 과장할 수 있다.

## 10. 재현 가능한 실행 노트

| 기록 항목 | 예시 |
|---|---|
| DLI 업데이트 파일명 | 원본·update ZIP 구분 |
| Isaac Sim 및 Extension 버전 | 실행 환경 식별 |
| USD·map revision | 장면 기준 |
| 시나리오·seed | 주행 재현 |
| 출력 폴더·파일 목록 | 데이터 확인 |
| 선별 규칙·제외 이유 | curated set 재현 |
| 학습 코드·평가 split | 모델 비교 기준 |

## 11. 스스로 점검하기

1. MobilityGen 자료는 실물 창고에서 수집한 데이터인가?
2. occupancy map과 USD world 좌표 정합을 어떻게 확인할까?
3. 기록 파일을 열어야 할 뿐 아니라 frame을 재생해야 하는 이유는?
4. 연속된 비디오 프레임을 무작위 분리하면 어떤 평가 문제가 생길 수 있는가?
5. 선별 단계에서 원본 기록을 보존해야 하는 이유는?

## 12. 다음 글

DAY 20은 4주 과정의 마무리로, Kit 앱에서 창고 디지털 트윈을 구성하고 scene·물리·미션 기능을 통합한다.

[← 18일차: 이동·도킹·컵 인식과 집기](https://www.sssrobotics.com/archive/mobile-dock-cup-pick-integration/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [20일차: Kit 창고 디지털 트윈](https://www.sssrobotics.com/archive/kit-warehouse-digital-twin/)

## References

- NVIDIA DLI 6 *Assembling Digital Twins for Physical AI* 업데이트 ZIP, 원본 내부 Day 20 MobilityGen 강의·실습·풀이
- 제공 코드: `patrol_scenario.py`, `reader.py`, `occupancy_map.py`, `l1_read_state.py`, `l2_dataset_stats.py`, `l3_frames.py`, `l4_export_mini.py`, `l5_gradio_viewer.py`, `l6_curate.py`, `l7_train_vision.py`, `l8_command_check.py`
