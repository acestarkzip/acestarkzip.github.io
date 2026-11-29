<!-- notion-to-github-managed -->
<!-- notion-page-id: 409d9e129df780e4a7a4ebe22c6c69ca -->
<!-- notion-last-edited-time: 2026-11-29T12:29:00.000Z -->

# Python #03 | 핵심 자료구조(List·Dict·Set)와 이터러블 객체

> - **날짜 :** 2026-10-19
> - **간단메모 :** 리스트·튜플·딕셔너리·집합의 특성과 성능 차이를 비교하고, 반복 가능한(Iterable) 객체의 활용법을 정리합니다.
> - **원본 노션 :** [바로가기 링크](https://app.notion.com/p/Python-03-List-Dict-Set-409d9e129df780e4a7a4ebe22c6c69ca)

---

- [📚 2주차 Python 기초&심화 문법 (2026.10.15 Thu ~ 2026.10.20 Tue)](#notion-heading-40ad9e129df78083b117c2879b05254b)
    - [📕 C. Function, Module & File I/O (2026.10.19 Mon)](#notion-heading-40ad9e129df7802b8f85e03dc4446953)
        - [📃 a. Function (함수)](#notion-heading-40ad9e129df780a6aa0bd56b2b0e6539)
        - [📃 b. Module & Library (모듈과 라이브러리)](#notion-heading-40ad9e129df7807a8522f56d08fd5205)
        - [📃 c. File I/O (파일 입출력)](#notion-heading-40ad9e129df780beb7bdefa427ab2672)
        - [💡 핵심 요약](#notion-heading-40ad9e129df780f59f9ae6c04ad0f88b)

<a name="notion-heading-40ad9e129df78083b117c2879b05254b"></a>

# 📚 2주차 Python 기초&심화 문법 (2026.10.15 Thu ~ 2026.10.20 Tue)

<strong>Total : 4 days</strong>

<a name="notion-heading-40ad9e129df7802b8f85e03dc4446953"></a>

## 📕 C. Function, Module & File I/O (2026.10.19 Mon)

<a name="notion-heading-40ad9e129df780a6aa0bd56b2b0e6539"></a>

### 📃 a. Function (함수)

- <strong>Function</strong> : 특정 작업을 수행하도록 코드를 묶어 놓은 기능
- `def`로 정의하고, 필요할 때 호출하여 재사용
- <strong>Parameter(매개변수)</strong> : 함수에 전달받는 값을 저장하는 변수
- <strong>Return(반환값)</strong> : 함수 실행 결과를 호출한 곳으로 돌려주는 값

```text
def add(a, b):
    return a + b

result = add(3, 5)
print(result)  # 8
```

- `def` : 함수 정의
- `return` : 결과 반환
- 기본값을 지정하거나 여러 값을 반환할 수도 있음

<a name="notion-heading-40ad9e129df7807a8522f56d08fd5205"></a>

### 📃 b. Module & Library (모듈과 라이브러리)

- <strong>Module</strong> : Python 코드가 작성된 하나의 `.py` 파일
- <strong>Library</strong> : 특정 기능을 활용할 수 있도록 모아 놓은 코드와 도구
- `import`로 모듈을 불러와 기능 사용
- <strong>표준 라이브러리</strong>는 Python 설치 시 기본 제공되며, 외부 라이브러리는 별도 설치가 필요할 수 있음

```text
import math
print(math.sqrt(16))  # 4.0
```

<strong>외부 라이브러리 설치 예시</strong>

```text
pip install numpy
```

```text
import numpy as np
print(np.array([1, 2, 3]))
```

- `math` : 수학 관련 기능
- `numpy` : 배열 및 수치 계산
- `as np` : 라이브러리에 별칭 지정

<a name="notion-heading-40ad9e129df780beb7bdefa427ab2672"></a>

### 📃 c. File I/O (파일 입출력)

- <strong>File I/O</strong> : 파일에서 데이터를 읽거나 파일에 데이터를 저장하는 작업
- `open()`으로 파일을 열고 `with`를 사용해 작업이 끝나면 자동으로 파일을 닫음
- 주요 모드: `r`(읽기), `w`(쓰기·덮어쓰기), `a`(내용 추가)

```text
# 파일 쓰기
with open("data.txt", "w", encoding="utf-8") as f:
    f.write("Hello Python\n")
```

```text
# 파일 읽기
with open("data.txt", "r", encoding="utf-8") as f:
    content = f.read()

print(content)
```

| 메서드 | 기능 |
| --- | --- |
| `read()` | 전체 내용 읽기 |
| `readline()` | 한 줄 읽기 |
| `readlines()` | 모든 줄을 리스트로 읽기 |
| `write()` | 문자열 쓰기 |

※ `w` 모드는 기존 파일 내용을 덮어쓰므로 주의합니다.

---

<a name="notion-heading-40ad9e129df780f59f9ae6c04ad0f88b"></a>

### 💡 핵심 요약

- <strong>Function</strong> : 코드를 기능별로 나누어 재사용
- <strong>Module &amp; Library</strong> : 다른 파일이나 라이브러리의 기능 활용
- <strong>File I/O</strong> : 파일 읽기·쓰기·추가를 통한 데이터 관리

<strong>🎯 학습 목표:</strong> 함수를 정의하고 모듈을 활용하며, 파일 입출력을 통해 데이터를 저장하고 불러올 수 있다.
