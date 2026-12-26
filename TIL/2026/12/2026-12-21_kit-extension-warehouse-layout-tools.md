# Kit 익스텐션으로 창고 배치 도구 만들기: 쌓고, 떨어뜨리고, 길 검사하기

> - **날짜 :** 2026-12-21
> - **내용 :** 손으로 반복하던 창고 배치 확인을 Kit 익스텐션의 버튼으로 만든다. 앱이 기록한 명령을 코드로 옮기는 법, 끌 때 정리하지 않으면 생기는 오류, 앱을 멈추지 않고 기다리는 법, 로봇이 다닌 길을 막는지 검사하는 법을 입문자 눈높이로 정리한다.

학습일: 2026-12-21

---

## 요약

- 같은 클릭을 세 번 넘게 반복한다면 버튼으로 만들 때다. Kit 익스텐션은 앱 안에 내 버튼을 넣는 가장 짧은 길이다.
- 코드를 처음부터 쓰지 않아도 된다. 손으로 한 동작을 앱이 명령으로 기록해 주고, 그 명령을 버튼에 옮기면 된다.
- 익스텐션 오류의 상당수는 끌 때 치우지 않아서 생긴다. 창과 메뉴를 만들었다면 지우는 코드도 짝으로 쓴다.
- 완성한 도구는 더미를 쌓고, 3초 떨어뜨려 보고, 로봇이 다닌 길을 막는지 검사한다. "여기 놓아도 될까?"에 숫자로 답할 수 있다.

**English summary:** This note builds a small Omniverse Kit extension that places pallet stacks in a warehouse, runs a three second drop test, and checks whether the stack blocks paths a robot has already driven. It shows how to turn a recorded UI action into a button, why cleanup on shutdown matters, and how to wait without freezing the app. Numbers come from lecture demonstrations.

*NVIDIA DLI 과정에서 학습한 내용을 바탕으로 직접 재구성한 글이다. 본문의 수치와 화면은 강의 시연 기록이다.*

## 이 글을 읽는 순서

[17일차](https://www.sssrobotics.com/archive/openusd-workbooth-kit-extension/)에 익스텐션이 무엇으로 이루어지는지, [21일차](https://www.sssrobotics.com/archive/warehouse-measure-section-physics-experiments/)에 창고 배치를 손으로 재고 시험하는 방법을 봤다. 이번에는 둘을 합쳐 **배치를 확인하는 도구**를 만든다.

1~2절은 버튼 하나를 만드는 과정, 3절은 꼭 한 번 겪는 정리 오류다. 4~5절에서 떨어뜨리기와 길 검사를 붙이고, 6절에서 다른 PC로 옮긴다.

## 1. 무엇을 만들까

완성한 창의 이름은 Warehouse Tools다. 버튼을 누르면 물건이 정해 둔 자리에 생긴다.

![Warehouse Tools 창. 팔레트·상자·컨베이어 버튼 아래에 기본 도형 버튼을 더한 모습](https://www.sssrobotics.com/images/articles/kit-extension-warehouse-layout-tools/image-01-tools.webp)

*Warehouse Tools 창. 팔레트·상자·컨베이어 버튼 아래에 기본 도형 버튼을 더한 모습*

만들기 전에 "버튼을 누르면 무슨 질문에 답하는가"를 먼저 적는다.

| 버튼 | 답하는 질문 |
|---|---|
| Spawn Stack | 이 자리에 상자 몇 개를 쌓으면 어떤 모습인가? |
| Drop Test | 그 더미가 스스로 무너지지 않는가? |
| Check Paths | 로봇이 다니던 길을 막지 않는가? |
| Count Props | 지금 장면에 물건이 몇 개 있는가? |

## 2. 손동작을 버튼으로 옮긴다

### 틀을 만든다

21일차와 같은 `./repo.sh template new`에서 이번에는 Application 대신 Extension을 고르고, 창이 있는 Python UI 틀을 선택한다. 폴더가 생기면 앱의 `.kit` 파일에 익스텐션 이름을 한 줄 더하고 다시 빌드한다.

```toml
[dependencies]
"xyz.warehouse_tools" = {}
```

그 뒤로는 파이썬 파일을 저장할 때마다 앱이 익스텐션을 껐다 켠다. 앱을 다시 켜지 않아도 고친 내용이 바로 보인다.

### 앱이 적어 준 명령을 가져온다

팔레트 파일을 화면에 끌어 놓으면 팔레트가 생긴다. 이때 Commands 창을 열어 두면 앱이 방금 한 일을 명령으로 기록한다. 끌어 놓기의 정체는 `CreatePayloadCommand`였다. 이 줄을 복사해 버튼 함수에 넣는다.

```text
손으로 해 본다 → 기록된 명령을 복사한다 → 버튼에 넣는다 → 바뀌는 값만 빈칸으로 뺀다
```

복사한 코드는 그대로 돌지 않는다. `<omni.usd... object at 0x...>`처럼 꺾쇠로 적힌 부분은 코드가 아니라 "이런 물건이 있었다"는 설명이기 때문이다. 지금 열린 장면을 가져오는 코드로 바꾼다.

### 바뀌는 값만 빈칸으로 뺀다

팔레트·상자·컨베이어 버튼은 이름과 위치만 다르다. 같은 코드를 세 번 쓰지 말고 함수 하나로 모은다. 아래는 구조를 보여 주는 예시다.

```python
def _spawn(self, name, pos):
    ctx = omni.usd.get_context()
    path = omni.usd.get_stage_next_free_path(ctx.get_stage(), f"/Root/{name}", False)
    omni.kit.commands.execute(
        "CreatePayloadCommand",
        usd_context=ctx, path_to=path,
        asset_path=f"{ASSETS}/{name}.usda", instanceable=False)
    omni.kit.commands.execute(
        "TransformPrimSRT", path=path, new_translation=pos)

ui.Button("Add Pallet", clicked_fn=lambda: self._spawn("pallet", (3, -8, 0)))
ui.Button("Add Crate",  clicked_fn=lambda: self._spawn("crate",  (3, -8, 0.122)))
```

`lambda:`는 "누를 때 실행하라"는 뜻이다. 빼먹으면 창이 만들어지는 순간 물건이 생기고 버튼은 아무 일도 하지 않는다. 앱의 명령(command)으로 만들었으므로 Ctrl+Z로 되돌릴 수 있다는 점도 덤이다.

## 3. 끌 때 치우지 않으면 생기는 일

Window 메뉴에 도구 이름을 넣어 창을 여닫게 했다. 그런데 파일을 저장하자 메뉴에서 이름이 사라지고 `no attribute '_window'` 오류가 나왔다.

![저장할 때마다 익스텐션은 꺼졌다 켜진다. 정리하지 않으면 지난번 메뉴가 남아 없는 창을 찾는다](https://www.sssrobotics.com/images/articles/kit-extension-warehouse-layout-tools/diagram-cleanup.svg)

*저장할 때마다 익스텐션은 꺼졌다 켜진다. 정리하지 않으면 지난번 메뉴가 남아 없는 창을 찾는다*

저장은 곧 "껐다 켜기"다. 예전 메뉴가 남은 채로 새로 켜지면, 남은 메뉴가 이미 없어진 창의 상태를 물어보다가 오류를 낸다. 만든 순서의 반대로 지우면 된다.

```python
def on_startup(self, ext_id):
    self._window = ui.Window("Warehouse Tools", width=320, height=420)
    self._menu = [MenuItemDescription(name="Warehouse Tools",
                                      onclick_fn=self._toggle_window)]
    omni.kit.menu.utils.add_menu_items(self._menu, "Window")

def on_shutdown(self):
    omni.kit.menu.utils.remove_menu_items(self._menu, "Window")  # 메뉴 먼저
    self._window.destroy()                                       # 창은 그다음
    self._window = None
```

⚠️ 고친 뒤에도 오류가 남으면 앱을 한 번 완전히 껐다 켠다. 고치기 전에 남은 메뉴는 새 코드가 지울 수 없다.

💡 확인 방법은 간단하다. 파일을 두 번 연달아 저장하고, 메뉴에 이름이 하나만 있는지 본다.

## 4. 떨어뜨려 본다: 3초를 어떻게 기다릴까

Drop Test는 물리를 3초 재생하고, 상자가 처음보다 0.15 m 넘게 내려갔으면 "떨어졌다"고 센다. 문제는 3초를 기다리는 방법이다.

| 방법 | 3초 동안 앱은 | 시험이 되는가 |
|---|---|---|
| `time.sleep(3)` | 화면도 물리도 멈춘다. | 안 된다. 상자가 떨어질 시간이 흐르지 않는다. |
| `async`와 `await` | 한 프레임씩 계속 움직인다. | 된다. |

`sleep`은 앱 전체를 재운다. `await app.next_update_async()`는 "화면을 한 번 그릴 동안 다른 일을 하라"는 뜻이라 물리가 계속 돈다.

```python
async def _drop_test(self):
    before = self._crate_heights()
    timeline = omni.timeline.get_timeline_interface()
    app = omni.kit.app.get_app()
    timeline.play()
    start = time.time()
    while time.time() - start < 3.0:
        await app.next_update_async()
    after = self._crate_heights()
    timeline.stop()
    fell = [p for p in before if before[p] - after[p] > 0.15]
    self._label.text = f"fell {len(fell)}"
```

높이는 멈추기 **전에** 읽어야 한다. 멈추면 상자가 처음 자리로 돌아가 언제나 0개가 떨어진 것으로 나온다.

### 반듯하게 쌓은 것만 시험하면 안 된다

시연에서 반듯하게 쌓은 6단은 무너지지 않았다. 하지만 현장의 상자는 조금씩 어긋난다. 그래서 상자마다 옆으로 어긋나는 정도(jitter)를 넣어 7단을 시험했다.

| 어긋난 정도 | 떨어진 상자 |
|---|---|
| 0.12 m | 0개 |
| 0.20 m | 1개 |

이 표에서 말할 수 있는 것은 두 지점뿐이다. 0.15 m에서 안전한지, 8단이면 어떤지는 시험하지 않았으므로 "모른다"고 적는다.

## 5. 길을 막는지 검사한다

[19일차](https://www.sssrobotics.com/archive/mobilitygen-warehouse-patrol-dataset/)에 로봇이 창고를 돌아다닌 기록을 남겼다. 그 길을 바닥에 선으로 그리면, 새 더미가 로봇의 길을 막는지 알 수 있다.

기준은 0.6 m로 잡았다. 로봇 몸이 지나갈 폭에 여유를 더한 값이다. 길에서 물건까지 0.6 m보다 가까우면 막힘이다.

![로봇을 따라가는 원이 0.6 m다. 원 안에 들어오는 A는 막힘, 멀리 있는 C는 통과다](https://www.sssrobotics.com/images/articles/kit-extension-warehouse-layout-tools/diagram-path.svg)

*로봇을 따라가는 원이 0.6 m다. 원 안에 들어오는 A는 막힘, 멀리 있는 C는 통과다*

![시연 화면. 왼쪽은 기록된 길을 불러온 모습, 오른쪽은 검사한 뒤 막힌 길이 붉게 바뀐 모습](https://www.sssrobotics.com/images/articles/kit-extension-warehouse-layout-tools/image-02-paths.webp)

*시연 화면. 왼쪽은 기록된 길을 불러온 모습, 오른쪽은 검사한 뒤 막힌 길이 붉게 바뀐 모습*

시연에서 통로 가운데(A)에 놓은 더미는 길과 0.00 m라서 막힘이었고, 벽 쪽(C)으로 옮기자 가장 가까운 길과 1.40 m 떨어져 통과했다.

⚠️ 통과했다고 "안전하다"는 뜻은 아니다. **이미 기록한 길**과 겹치지 않는다는 뜻이다. 로봇이 앞으로 새로 갈 길이나 더 큰 로봇은 검사하지 않았다. 도구 화면에도 기준값과 기록 수를 함께 표시해 두면 오해가 줄어든다.

## 6. 다른 PC로 옮긴다

익스텐션 폴더(`source/`)만 복사하면 다른 PC에서 빌드가 앱을 찾지 못한다. 앱 이름이 바깥 파일 두 곳에도 적혀 있기 때문이다.

| 함께 옮길 것 | 들어 있는 내용 |
|---|---|
| `source/` | 앱 설정과 익스텐션 코드 |
| `premake5.lua`의 `define_app` 줄 | 빌드할 앱 이름 |
| `repo.toml`의 `apps` 목록 | 실행 목록에 나올 앱 이름 |

에셋 경로에 내 계정 이름이 들어 있지 않은지도 확인한다. `os.path.expanduser("~/...")`로 적으면 누구의 PC에서든 그 사람의 홈 폴더를 찾는다.

## 7. 직접 따라가기: 실습 로드맵

### 전체 흐름

```text
틀 만들기 → 앱에 등록 → 버튼 하나 → 메뉴와 정리 → 쌓기 → 떨어뜨리기 → 길 검사
```

### 필요 환경

- 21일차에 만든 Kit 앱과 창고 장면
- 상자·팔레트 USD 파일. 충돌 형상과 강체 설정이 들어 있어야 떨어뜨리기 시험이 된다.
- 길 검사를 하려면 19일차에 만든 주행 기록. 없으면 4절까지만 해도 도구로 쓸 수 있다.

| 순서 | 목적 | 핵심 작업 | ✅ 성공 기준 |
|---|---|---|---|
| 1 | 틀 | Extension 틀을 만들고 `.kit`에 등록 | 앱에 빈 창이 뜬다. |
| 2 | 바로 반영 | 창 글자를 고치고 저장 | 앱을 다시 켜지 않아도 바뀐다. |
| 3 | 버튼 | 기록된 명령을 옮기고 고친다. | 팔레트가 생기고 Ctrl+Z로 사라진다. |
| 4 | 정리 | 두 번 연달아 저장 | 메뉴 이름이 하나이고 오류가 없다. |
| 5 | 시험 | 6단을 쌓고 Drop Test | 앱이 멈추지 않고 결과가 나온다. |
| 6 | 길 | 막히는 자리와 비켜난 자리를 하나씩 검사 | 거리와 판정이 함께 나온다. |

### AI에게 도움받기

| AI에게 만들어 달라고 할 것 | 확인할 점 |
|---|---|
| Commands 창에서 복사한 코드를 함수로 정리 | 꺾쇠로 적힌 객체를 실제 코드로 바꿨는지 |
| 메뉴와 창이 있는 익스텐션 뼈대 | `on_shutdown`에서 메뉴와 창을 모두 지우는지 |
| 점과 선분 사이의 최단 거리 함수 | 선분 끝을 넘어간 경우도 처리하는지 |

막히면 "Kit 버전 + 고친 파일 전체 + 콘솔 오류 전문"을 함께 준다. 오류 한 줄만 주면 정리 문제인지 경로 문제인지 구분하기 어렵다.

## 8. 헷갈리기 쉬운 점

| 구분 | 차이 |
|---|---|
| 저장 vs 재시작 | 저장하면 익스텐션만 다시 켜진다. `.kit`을 고쳤으면 앱을 다시 켠다. |
| 창 숨기기 vs 없애기 | X를 누르면 숨을 뿐이다. `destroy()`를 불러야 없어진다. |
| 기록된 명령 vs 실행할 코드 | 기록은 설명이 섞여 있다. 객체와 경로를 고쳐야 코드가 된다. |
| 통과 vs 안전 | 통과는 시험한 조건에서 문제가 없다는 뜻이다. |

## 9. 핵심 정리

| 용어 | 한 줄 정의 |
|---|---|
| 핫 리로드(hot reload) | 코드를 저장하면 익스텐션만 껐다 켜서 바로 반영하는 기능이다. |
| 명령(command) | 되돌리기까지 지원하는 Kit의 동작 단위다. |
| `on_startup` / `on_shutdown` | 익스텐션이 켜질 때와 꺼질 때 불리는 함수다. |
| 비동기(async) | 기다리는 동안 앱이 다른 일을 계속하게 하는 방식이다. |
| 여유 거리(clearance) | 로봇과 물건 사이에 꼭 남겨야 하는 거리다. |

### 스스로 점검하기

<details>
<summary>버튼을 누르지 않았는데 팔레트가 생겼다. 무엇을 빠뜨렸을까?</summary>

`clicked_fn`에 `lambda:` 없이 함수를 바로 불렀을 가능성이 크다. 창을 만들 때 함수가 실행된 것이다.

</details>

<details>
<summary>Drop Test 결과가 언제나 0개라면 어디를 볼까?</summary>

재생을 멈춘 뒤에 높이를 읽고 있지 않은지 본다. 멈추면 상자가 처음 위치로 돌아간다. 상자에 강체 설정이 있는지도 확인한다.

</details>

<details>
<summary>어긋남 0.12 m에서 괜찮았으니 0.15 m도 괜찮다고 말해도 될까?</summary>

안 된다. 0.20 m에서는 떨어졌으므로 그 사이 어딘가에 경계가 있다. 0.15 m는 직접 시험해야 한다.

</details>

<details>
<summary>길 검사를 통과했는데도 로봇이 부딪힐 수 있을까?</summary>

그렇다. 검사한 것은 과거에 다닌 길이다. 새 경로로 가거나 로봇이 더 크면 결과가 달라진다.

</details>

## 10. 다음 글

다음 글에서는 로봇이 볼 데이터로 넘어간다. 오리 로봇의 카메라로 합성 이미지를 만들고, 학습에 넣기 전에 무엇을 점검해야 하는지 본다.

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
21. [USD Explorer로 창고를 직접 재고 떨어뜨려 보기: 측정·단면·물리 실험](https://www.sssrobotics.com/archive/warehouse-measure-section-physics-experiments/)
22. Kit 익스텐션으로 창고 배치 도구 만들기: 쌓고, 떨어뜨리고, 길 검사하기 (이 글)

</details>

<details>
<summary>파트 6. 합성 데이터와 로봇 AI 평가 (23~25편)</summary>

23. [합성 데이터셋 점검하기: 이름표·분포·시드·데이터 누수](https://www.sssrobotics.com/archive/synthetic-dataset-quality-check-seed-leakage/)
24. [Cosmos로 시뮬레이션 영상 바꾸기: 겉모습은 새로, 정답 상자는 그대로](https://www.sssrobotics.com/archive/cosmos-restyle-simulation-video-labels/)
25. [로봇팔 AI 정책 평가하기: GR00T와 SO-101의 성공률 읽기](https://www.sssrobotics.com/archive/groot-so101-policy-evaluation-success-rate/)

</details>

## References

- [NVIDIA Omniverse Kit — omni.kit.menu.utils 예제](https://docs.omniverse.nvidia.com/kit/docs/omni.kit.menu.utils/2.2.8/Example.html)
- [NVIDIA Omniverse kit-app-template 저장소](https://github.com/NVIDIA-Omniverse/kit-app-template)
