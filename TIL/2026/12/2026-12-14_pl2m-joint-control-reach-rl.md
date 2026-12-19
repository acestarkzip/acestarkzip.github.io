<!-- notion-to-github-managed -->
<!-- notion-page-id: 43bd9e129df78181977bd8e0711e3c69 -->

# PL-2M 관절 제어와 Reach 강화학습: 에셋부터 목표 도달까지

> - **날짜 :** 2026-12-14
> - **내용 :** PL-2M을 Isaac Sim·Isaac Lab에 구성하고 TF·URDF, 관절 drive와 중력 보상, Manager-Based Reach 학습·평가를 이어 본다.

학습일: 2026-12-14

---

## 요약

- DAY 16은 사족보행에서 로봇팔 조작으로 넘어가 PL-2M 에셋의 구조와 관절 제어를 살핀다.
- USD·URDF·TF·관절 drive를 확인한 뒤, 중력이 있는 장면에서 목표 자세를 따라가도록 구성한다.
- Reach 과제는 end-effector가 목표 위치에 가까워지도록 학습하는 예제이며, 물체 파지나 충돌 회피 전체를 자동으로 해결하지 않는다.
- Manager-Based 환경의 관찰·행동·종료·보상을 읽고 평가 조건을 분리한다.

**English summary:** This note introduces the PL-2M robot arm in Isaac Sim and Isaac Lab. It connects the asset and TF structure to joint drives and gravity compensation, then frames a Manager-Based reach task as a reinforcement-learning problem with separate training and evaluation criteria.

*사용자가 제공한 NVIDIA DLI STEPS DLI3+DLI5 자료의 STEP 4-1~4-10 및 코드 리뷰 4 자료를 기반으로 재구성했다. 수업 자료의 결과를 현재 환경에서 실행했다고 주장하지 않는다.*

## 이 글을 읽는 순서

DAY 15는 인식 결과를 팔의 파지 자세와 연결했다. DAY 16은 팔이 목표 위치까지 정확히 도달하는 제어와 학습 환경을 들여다본다. 먼저 모델의 좌표계와 조인트를 읽고, drive의 물리 의미를 살핀 뒤, 보상과 평가 기준을 정리한다.

## 1. PL-2M과 Reach 과제

Reach는 로봇팔의 end-effector가 주어진 목표 pose 또는 위치로 이동하도록 하는 과제다. grasp처럼 손가락 접촉과 물체 구속이 포함될 수도 있지만, 기본 Reach 목표는 로봇팔의 목표점 도달이다.

| 구성 | 이 과제에서의 역할 |
|---|---|
| PL-2M 로봇 모델 | 링크·관절과 관성·충돌을 정의 |
| joint drive | 관절 목표를 실제 토크/움직임으로 변환 |
| 관찰 | 관절 상태와 목표 상대 위치 등 정책 입력 |
| 행동 | 선택한 구동 관절의 목표 변화 |
| 보상 | 목표 도달, 안정성, 불필요한 움직임을 평가 |
| 종료 조건 | 성공 거리 또는 시간 한계로 episode 종료 |

상태 표현·행동 차원은 제공된 태스크 설정을 기준으로 확정한다. 로봇 모델이나 관절 선택을 바꾸면 숫자도 바뀐다.

## 2. 로봇 에셋과 좌표계를 읽는다

실습은 PL-2M을 Isaac Sim에서 불러오고 Isaac Lab 과제로 연결한다. USD는 장면·물리·시각 속성을 구성하는 형식이고, URDF는 로봇 링크와 조인트 관계 및 일부 물리 속성을 기술한다. 둘 사이를 변환하거나 reference로 연결할 때 기준 frame과 단위가 보존되는지 확인해야 한다.

```text
world → base_link → arm links → tool/end-effector frame
```

TF 트리는 각 링크 사이 변환을 나타낸다. reach 목표가 어느 frame 기준인지, tool frame이 말단 링크에 올바르게 붙어 있는지 확인한다. 축 방향이나 원점이 다르면 계산상 목표와 화면상 손끝 위치가 달라진다.

## 3. 관절 순서와 joint type

정책 행동 배열의 인덱스는 특정 관절에 대응한다. articulation의 이름·순서를 출력해 제공 task 설정의 action order와 비교한다. fixed joint, revolute joint, mimic 또는 gripper 관절이 action에 들어가는지는 로봇 구성과 태스크에 달렸다.

| 질문 | 점검 |
|---|---|
| 제어 대상 관절은 무엇인가? | joint name과 action term |
| 축 방향은 무엇인가? | USD joint axis와 frame |
| 제한 범위는? | position·velocity·effort limits |
| 시작 자세는 유효한가? | joint state와 충돌 여부 |
| end-effector는 어디인가? | frame transform과 시각화 |

관절이 모두 움직이는 것을 확인했다고 해서 각 목표 관절이 올바른 순서로 제어된 것은 아니다. 관절 하나씩 작은 목표를 보내 반응 관절과 부호를 확인한다.

## 4. Drive 값: stiffness와 damping

관절 drive는 목표와 현재 관절 상태 사이 차이를 이용해 운동을 만든다. stiffness는 위치 오차에 대한 반응 크기를, damping은 속도에 대한 감쇠를 나타내는 데 쓰인다. 너무 낮은 값은 목표를 따라가지 못하고, 너무 높은 값은 진동·큰 힘·수치 불안정을 유발할 수 있다.

```text
토크 근사 = stiffness × (목표 위치 - 현재 위치)
            - damping × 현재 속도
```

이 식은 PD 계열 제어 개념을 보여 주는 단순화다. 실제 Isaac Sim drive·actuator 설정에는 단위와 solver, effort limit 등 구현별 요소가 있으므로 해당 속성 정의를 확인한다.

## 5. 중력 보상은 무게를 없애지 않는다

팔을 수평으로 뻗으면 중력 토크가 커지고 관절은 목표에서 처질 수 있다. 중력 보상은 모델의 중력 토크를 추정해 구동 명령에 보태는 방법이다. 정확한 링크 질량·관성·방향과 관절 부호에 의존한다.

보상 없이 reach 동작을 확인한 뒤 보상 항을 켜서 차이를 비교한다. 목표 위치 오차만이 아니라 관절 토크·진동·정착 시간·동작 범위를 함께 본다. 가상 중력 보상은 실제 모터의 연속 토크 한계와 열 특성을 검증하지 않는다.

## 6. Reach를 강화학습 문제로 표현한다

정책은 현재 관절 상태와 목표 상대 위치를 관찰하고 관절 행동을 출력한다. 보상은 목표와의 거리 감소, 최종 도달, 움직임의 매끄러움이나 큰 행동 제한을 반영할 수 있다. 어떤 항이 있는지는 제공된 환경 구성에서 확인한다.

| 보상/조건 | 의도 | 잘못 설계했을 때 |
|---|---|---|
| 목표 거리 | end-effector를 목표로 이동 | 너무 약하면 목표를 무시 |
| 성공 보상 | 허용 거리 안에 들어옴 | 성공 조건이 측정 노이즈에 민감 |
| 행동/속도 벌점 | 매끄러운 움직임 유도 | 과하면 팔이 거의 움직이지 않음 |
| 관절 제한 | 도달 가능한 영역 유지 | 잘못된 제한은 과제 자체를 막음 |
| timeout | 무한 시행 방지 | 너무 짧으면 학습 기회가 부족 |

보상을 수정할 때는 기존 항을 한꺼번에 바꾸지 않는다. 항별 크기, 종료 사유, policy output과 trajectory를 기록해 무엇이 행동을 바꿨는지 알 수 있게 한다.

## 7. Manager-Based 환경 구성

Manager-Based는 관찰·행동·보상·이벤트·종료 조건을 관리 단위로 분리해 조합하는 방식이다. 과제 설정을 읽을 때는 이름만 보지 말고 실제 manager term과 함수 매개변수를 따라간다.

1. 로봇 articulation과 scene entity 연결 확인
2. 관찰 term의 frame·단위·차원 확인
3. action term의 joint 목록·scale·제한 확인
4. reward term별 값·가중치와 계산 주기 확인
5. reset event가 목표와 로봇을 어떻게 초기화하는지 확인
6. termination 조건과 timeout 확인

학습 전에 단일 환경에서 한 번 reset하고 관찰과 행동 텐서의 크기·범위를 확인한다. GPU 병렬 학습은 개별 환경의 오설정을 더 빨리 반복할 수 있으므로, 작은 단위 진단을 먼저 한다.

## 8. 훈련과 평가를 분리한다

학습 곡선이 높아져도 목표 도달의 품질이 자동으로 확인되지는 않는다. 별도 seed와 초기 joint state, 목표 위치 집합에서 정책을 평가하고 성공률, 최종 거리, 정착 시간, joint limit 접근과 충돌 여부를 기록한다.

| 지표 | 측정 의미 |
|---|---|
| 성공률 | 성공 판정 조건을 만족한 episode 비율 |
| 최종 위치 오차 | end-effector와 목표 사이 거리 |
| 정착 시간 | 허용 범위에 들어와 유지되기까지의 시간 |
| 제한 위반 | joint limit/effort limit 초과 여부 |
| 반복성 | 여러 시작·목표에서 결과 분산 |

강의 시연값을 재현 데이터처럼 표기하지 않는다. 실제 실행 기록이 없다면 실습 구조와 평가 방법만 설명한다.

## 9. MoveIt과의 관계

DLI 자료는 Isaac Lab 학습 흐름과 MoveIt 기반 모션 계획을 비교한다. 강화학습 정책은 경험을 바탕으로 관찰에서 행동을 직접 계산할 수 있고, MoveIt은 로봇 모델과 planning scene 안에서 목표 궤적을 탐색한다. 둘 중 하나가 언제나 우월한 것이 아니라, 작업 목표·실시간 요구·데이터·검증 가능성에 따라 선택한다.

## 10. 핵심 정리와 점검 질문

1. PL-2M USD/URDF의 joint·frame·축·제한이 제어와 일치하는지 먼저 읽는다.
2. drive stiffness/damping은 목표 추종과 안정성 사이의 조정값이다.
3. 중력 보상은 모델의 중력 효과를 보완하지만 실제 구동기 용량을 보증하지 않는다.
4. Reach 성공은 grasp 또는 물체 조작 성공과 같지 않다.
5. 학습 곡선과 별도 평가 지표, 시각적 재생을 함께 사용한다.

스스로 점검하기: target pose의 기준 frame은 무엇인가? action 배열 0번 관절은 무엇인가? 보상이 높지만 최종 거리 오차가 크면 어떤 종료·스케일 항을 확인할까? 중력 보상 추가 뒤 토크가 제한에 닿으면 어떤 추정 또는 제한을 검토해야 할까?

## 11. 다음 글

DAY 17에서는 OpenUSD의 reference·payload·variant·layer 구조를 이용해 작업 부스를 구성하고, 이를 다루는 Kit 익스텐션을 만든다.

[← 15일차: GPU 인식과 Pick & Place](https://www.sssrobotics.com/archive/gpu-perception-pick-place/) · [연구노트 시리즈 전체 보기](https://www.sssrobotics.com/archive/) · [17일차: OpenUSD 작업 부스와 Kit 익스텐션](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)

## References

- NVIDIA DLI STEP 4 `present_STEP_4-1`~`4-10`, 사용자 제공 STEPS DLI3+DLI5 자료
- NVIDIA DLI 번외편 코드 리뷰 4: PL-2M, drive, 중력 보상, Reach 학습
- Isaac Lab·Isaac Sim 공식 문서: USD articulation 및 Manager-Based 환경 (설치 버전 기준)
