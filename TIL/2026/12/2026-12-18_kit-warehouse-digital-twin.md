<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df7813287a8cd80362863cc -->

# Kit 앱으로 창고 디지털 트윈 만들기: USD·물리·미션 통합

> - **날짜 :** 2026-12-18
> - **내용 :** OpenUSD Stage와 Kit 도구를 사용해 창고 장면을 조립하고, 물리·컨베이어·미션을 연결해 디지털 트윈 앱으로 구성한다.

학습일: 2026-12-18

---

## 요약

- 4주 과정 마지막 날은 USD 자산과 Kit 기능을 결합해 창고 장면을 앱 형태의 디지털 트윈으로 구성한다.
- Stage 탐색, layer/reference/payload/variant, 물리 속성, 컨베이어와 미션 구성을 단계별로 점검한다.
- 디지털 트윈은 시각적으로 닮은 장면만이 아니라 목적에 맞는 구조·물리·행동·데이터 연결을 포함해야 한다.
- 각 구성 요소의 입력·출력과 검증 기준을 남기고, 산업 현장과의 정합 수준을 과장하지 않는다.

**English summary:** The final day assembles a warehouse digital twin as a Kit application. It connects OpenUSD composition and asset management with physics, a conveyor, and mission behavior, while emphasizing that visual similarity alone does not validate a digital twin.

*NVIDIA DLI 6 Assembling Digital Twins for Physical AI 업데이트 ZIP의 Day 21 Kit app 자료를 사용자의 20일차 일정에 맞춰 재구성했다. 4주 로드맵 표기와 DLI ZIP 내부 day numbering이 다를 수 있음을 명시한다.*

## 이 글을 읽는 순서

DAY 19에서 MobilityGen 창고 순찰 데이터를 생성·검사했다. 마지막 날에는 장면 자체를 구성하고 로봇·물류 장비·물리 동작과 미션을 하나의 Kit 앱 안에서 살펴본다. 먼저 디지털 트윈의 범위를 정의하고, USD composition, 물리, 장비, 미션과 앱 구조를 연결한다.

## 1. 디지털 트윈은 무엇인가

디지털 트윈은 물리 대상 또는 운영 시스템과 목적에 맞게 대응되는 디지털 표현이다. 장면이 시각적으로 비슷한 것은 출발점이지만, 로봇·설비의 위치와 구조, 물리 속성, 센서, 제어·미션 상태가 사용 목적에 맞아야 한다.

| 표현 수준 | 포함 내용 | 한계 |
|---|---|---|
| 시각 장면 | geometry·재질·조명 | 물리 작동이 맞는지 모름 |
| 물리 시뮬레이션 | mass·collision·joint·접촉 | 실제 파라미터와 차이가 있을 수 있음 |
| 운영 연계 모델 | 센서·상태·명령 연결 | 통신·시간·데이터 품질 확인 필요 |
| 검증된 twin | 측정 데이터로 모델 오차 평가 | 특정 운용 범위와 갱신 절차 필요 |

이 실습으로 구축한 결과를 실제 공장의 검증된 twin으로 부르려면 현장 도면·센서·운전 데이터와 비교하는 별도 검증이 필요하다.

## 2. Kit 앱에서 Stage를 탐색한다

Kit은 USD Stage를 열고 편집하며 여러 확장 기능을 실행하는 애플리케이션 플랫폼이다. Day 21 자료는 Stage 탐색, layer·payload·variant, 리뷰 도구, 물리와 컨베이어, mission 구성을 포함한다.

초기 점검은 계층과 참조 관계에서 시작한다.

```text
/World
  /Warehouse
    /Floor
    /Racks
    /Conveyor
    /RobotStations
  /Robots
  /Sensors
  /Lighting
```

위 계층은 설명 예시이며 DLI 파일의 실제 prim 경로를 복제하지 않는다. 실제 Stage에서 root prim, units, up axis, 참조된 에셋 경로와 payload load 상태를 확인한다.

## 3. USD composition으로 자산을 관리한다

창고는 여러 에셋을 조립하므로 reference·payload·variant·layer 정책이 중요하다. 반복되는 선반은 재사용 가능한 에셋으로 참조하고, 큰 장면은 필요한 구간만 payload로 로드하며, variant로 장비 배치나 작업 구성을 선택할 수 있다. 팀 편집은 프로젝트 layer에 분리한다.

| USD 기능 | 창고 twin에서의 용도 |
|---|---|
| Reference | 공통 robot·랙·장비 asset 재사용 |
| Payload | 대형 warehouse 구역 지연 로딩 |
| Variant | 레이아웃·장비 옵션 선택 |
| Layer | 작업별 편집과 검토 분리 |
| Instance | 반복 자산의 메모리·구성 효율 |

경로가 깨지면 에셋이 비어 보일 수 있다. 전달 가능한 폴더 구조와 asset resolver 규칙을 정하고, 깨끗한 환경에서 다시 열어 확인한다.

## 4. Review 도구와 변경 추적

DLI 자료는 장면 변경사항을 검토하는 도구도 다룬다. 디지털 트윈의 변경은 rack 위치, collider, robot dock, sensor 위치처럼 시뮬레이션 결과에 영향을 줄 수 있다. 변경 layer, 작성자, 날짜, 의도와 검증 상태를 기록하면 화면에서 보이는 변경과 물리 결과를 연결하기 쉽다.

Review 기능은 버전 관리나 기술 검증 자체를 대신하지 않는다. 변경 후 주요 경로·충돌·미션이 영향을 받는지 다시 확인한다.

## 5. 물리 속성과 collider

시각 mesh와 collision shape는 목적이 다르다. 고해상도 시각 모델은 복잡할 수 있지만 물리 계산에는 간단한 collider가 더 안정적일 수 있다. 물체의 mass, friction, restitution, joint drive와 고정 여부가 동작에 영향을 준다.

| 속성 | 검증 질문 |
|---|---|
| Collider | 로봇·물체·바닥의 실제 접촉 형상이 있는가? |
| Mass / inertia | 예상 움직임을 만드는 현실적인 범위인가? |
| Friction | 바퀴·컨베이어·물체 접촉이 미끄러지는가? |
| Joint / drive | 회전축·구동 제한·고정점이 맞는가? |
| Solver / time step | 접촉·고속 이동에서 안정적인가? |

물리 값을 설정했다고 실제 물체의 물성이 측정된 것은 아니다. 현장 계측이나 데이터에 맞춰 모델을 조정한다.

## 6. 컨베이어와 물류 흐름

컨베이어는 일정 방향으로 물체를 이동시키는 장비다. 구현 방식에 따라 surface velocity, belt geometry, actuator나 별도 제어가 쓰일 수 있다. DLI 자료의 실제 구현을 열어 어떤 prim·속성·스크립트가 작동을 만드는지 확인한다.

테스트는 빈 벨트의 시각 회전과 물체 실제 이동을 구분한다. 물체가 belt 위에 놓이는 위치, 접촉 마찰, 진행 방향, 속도와 끝단에서의 정지를 확인한다. belt가 보여도 충돌·마찰이 없으면 물체를 운반하지 않을 수 있다.

## 7. Mission을 장면 동작에 연결한다

Mission은 장면 안에서 로봇·컨베이어·목표 물체가 수행할 작업 흐름을 표현한다. 예를 들어 컨베이어에서 물체를 감지하고 로봇이 픽업 지점으로 이동해 집고, 지정된 구역에 놓는다.

| Mission 단계 | 입력/대상 | 완료 신호 |
|---|---|---|
| 물체 도착 | belt·sensor | 위치·검출 조건 충족 |
| 로봇 접근 | 작업 goal | 로봇 pose 허용 범위 |
| 조작 | grasp/place pose | 물체가 잡히고 이동 |
| 배출 | conveyor·목적지 | 물체가 지정 zone에 안착 |
| 종료 | 작업 상태 | result·오류 원인 기록 |

DAY 18의 단계별 handoff와 연계해 각 작업의 timeout, cancel, retry와 안전 정지 기준을 명시한다.

## 8. 센서·로봇·미션의 데이터 계약

디지털 트윈의 구성 요소는 서로 같은 시간·좌표계·이름 규칙을 공유해야 한다. ROS 2와 연결되는 경우 namespace와 frame, topic type을 포함한 인터페이스 명세를 작성한다.

| 계약 항목 | 예시 |
|---|---|
| Coordinate frames | map, odom, base, camera, tool |
| Sensor messages | scan, RGB, depth와 timestamp |
| Command channels | velocity, joint/trajectory, gripper |
| Object identity | USD prim path ↔ perception label |
| Mission state | ID·current state·result·error |
| Time basis | simulation clock 또는 wall clock |

## 9. 앱 형태로 구성하기

Kit 앱은 필요한 extension을 활성화하고 시작 Stage, UI, 자산 경로와 작업 흐름을 묶는다. 제작 때는 Extension Manager에서 모든 기능을 수동으로 켜는 데 그치지 말고, 실행 시 필요한 dependency·extension·장면 경로가 명시돼 있는지 확인한다.

사용자 UI에는 현재 장면·미션 상태·오류를 보여 주고, 반복 실행을 쉽게 만드는 시작·정지·초기화 제어를 배치할 수 있다. 초기화 동작은 robot, object, conveyor, clock 상태를 일관되게 되돌려야 한다.

## 10. 디지털 트윈 검증 계획

| 검증 영역 | 비교 자료 | 지표 예시 |
|---|---|---|
| Geometry | 현장 도면·치수 | 위치·크기 오차 |
| Physics | 실제 물체 동작 | 속도·접촉·정착 차이 |
| Sensors | 실제 관측 자료 | noise·range·frame rate |
| Mission | 운영 작업 절차 | 완료율·처리 시간·오류 |
| Update | 현장 변경 이력 | 변경 반영 지연·버전 일치 |

검증 범위와 허용 오차를 지정하지 않은 ‘정확한 디지털 트윈’이라는 표현은 평가하기 어렵다. 적용하려는 사용 사례와 비교 기준을 함께 기록한다.

## 11. 4주 과정을 돌아보며

| 주차 | 학습 흐름 | 마지막 날의 연결 |
|---|---|---|
| 1주 | 로봇·시뮬레이터·USD·ROS 2 | 모델과 통신 기초 |
| 2주 | 센서 인식·합성 데이터·Physical AI | 센서·학습 환경 |
| 3주 | RL·Sim-to-Real·Nav2·조작 | 정책과 자율 제어 |
| 4주 | 팔 제어·USD·미션·MobilityGen·Kit | 시스템·데이터 통합 |

## 12. 스스로 점검하기

1. 시각적으로 비슷한 장면만으로 디지털 트윈이 검증됐다고 할 수 없는 이유는?
2. reference와 payload를 창고 구성에 어떻게 다르게 사용할 수 있는가?
3. 컨베이어 벨트의 애니메이션만 있고 물체가 움직이지 않으면 무엇을 점검할까?
4. USD prim과 인식 label 사이 대응 관계가 필요한 이유는?
5. 디지털 트윈의 현실 정합을 주장하려면 어떤 기준 데이터가 필요한가?

## 13. 시리즈 바로가기

[← 19일차: MobilityGen 창고 순찰 데이터](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [1일차부터 전체 아카이브](https://www.sssrobotics.com/archive/)

## References

- NVIDIA DLI 6 *Assembling Digital Twins for Physical AI* 업데이트 ZIP 내부 Day 21 Kit app 자료
- DLI 실습: Stage Explorer, layer/payload/variant, Review tools, physics, conveyor, mission
- OpenUSD·Omniverse Kit 공식 문서 (실행 환경 버전별 확인 권장)
