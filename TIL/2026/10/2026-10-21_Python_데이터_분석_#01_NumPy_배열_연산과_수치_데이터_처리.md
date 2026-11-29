<!-- notion-to-github-managed -->
<!-- notion-page-id: 409d9e129df780de9ff5fcbc31efe7b6 -->
<!-- notion-last-edited-time: 2026-11-29T12:29:00.000Z -->

# Python 데이터 분석 #01 | NumPy 배열 연산과 수치 데이터 처리

> - **날짜 :** 2026-10-21
> - **간단메모 :** 고속 벡터·행렬 연산을 지원하는 NumPy ndarray의 메모리 구조와 브로드캐스팅 등 핵심 수치 처리 기법을 정리합니다.
> - **원본 노션 :** [바로가기 링크](https://app.notion.com/p/Python-01-NumPy-409d9e129df780de9ff5fcbc31efe7b6)

---

- [📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)](#notion-heading-40ad9e129df780329e7dd4172dbd58c7)
    - [📕 A. NumPy (2026.10.21 Wed)](#notion-heading-40ad9e129df78086b367e86f9fc7a44a)
        - [📃 a. Google Colab (구글 코랩)](#notion-heading-40ad9e129df780abbe95e0a22922a0a4)
        - [📃 b. NumPy (고속 수치 계산의 기반)](#notion-heading-40ad9e129df780f2b90ad566d1f3adca)
        - [📃 NumPy 주요 기능](#notion-heading-40ad9e129df780f9b6b7f04867237d60)
        - [📃 배열 연산 (Vectorization)](#notion-heading-40ad9e129df780ca9871ea121f61f1f8)
        - [📃 다차원 배열 (Dimensions)](#notion-heading-40ad9e129df780f7a3d5c83c617aa022)
        - [💡 핵심 요약](#notion-heading-40ad9e129df780ceb50ee3d97c223a05)

<a name="notion-heading-40ad9e129df780329e7dd4172dbd58c7"></a>

# 📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)

<strong>Total : 3 days</strong>

<a name="notion-heading-40ad9e129df78086b367e86f9fc7a44a"></a>

## 📕 A. NumPy (2026.10.21 Wed)

<a name="notion-heading-40ad9e129df780abbe95e0a22922a0a4"></a>

### 📃 a. Google Colab (구글 코랩)

- <strong>Google Colab</strong> : 웹 브라우저에서 Python 코드를 작성하고 실행할 수 있는 클라우드 기반 환경
- 별도의 Python 개발 환경 설치 없이 노트북 형태로 코드 실행 가능
- <strong>주요 활용</strong> : 데이터 분석, 머신러닝, 딥러닝 실습
- <strong>GPU 런타임</strong> : 지원되는 환경에서 GPU를 활용해 연산 가능

<a name="notion-heading-40ad9e129df780f2b90ad566d1f3adca"></a>

### 📃 b. NumPy (고속 수치 계산의 기반)

- <strong>NumPy</strong> : 배열(Array)을 기반으로 대량의 숫자 데이터를 효율적으로 계산하는 Python 라이브러리
- <strong>ndarray</strong> : NumPy의 핵심 자료구조인 다차원 배열
- Python 리스트보다 수치 연산에 효율적이며, 여러 요소에 연산을 한 번에 적용할 수 있음 (<strong>Vectorization</strong>)

```text
import numpy as np

arr = np.array([1, 2, 3, 4, 5])

print(arr * 2)      # [ 2  4  6  8 10]
print(arr.mean())   # 3.0
print(arr.sum())    # 15
```

<a name="notion-heading-40ad9e129df780f9b6b7f04867237d60"></a>

### 📃 NumPy 주요 기능

| 문법 | 기능 |
| --- | --- |
| `np.array()` | 배열 생성 |
| `np.zeros((2, 3))` | 0으로 채운 배열 생성 |
| `np.ones((2, 3))` | 1로 채운 배열 생성 |
| `np.arange(0, 10, 2)` | 일정 간격의 배열 생성 |
| `arr.shape` | 배열의 형태 확인 |
| `arr.ndim` | 배열의 차원 확인 |
| `arr.reshape()` | 배열 형태 변경 |
| `arr.mean()` | 평균 계산 |
| `arr.sum()` | 합계 계산 |
| `arr.max()` / `arr.min()` | 최댓값 / 최솟값 계산 |

<a name="notion-heading-40ad9e129df780ca9871ea121f61f1f8"></a>

### 📃 배열 연산 (Vectorization)

- 반복문 없이 배열의 여러 요소에 연산을 한 번에 적용
- 대량의 수치 데이터 처리에 유용

```text
import numpy as np

a = np.array([10, 20, 30])
b = np.array([1, 2, 3])

print(a + b)  # [11 22 33]
print(a * b)  # [10 40 90]
```

<a name="notion-heading-40ad9e129df780f7a3d5c83c617aa022"></a>

### 📃 다차원 배열 (Dimensions)

- <strong>1차원 배열</strong> : 숫자가 일렬로 나열된 형태
- <strong>2차원 배열</strong> : 행(Row)과 열(Column)로 구성된 형태
- `shape` : 각 차원의 크기를 확인하는 속성

```text
arr = np.array([[1, 2, 3],
                [4, 5, 6]])

print(arr.shape)  # (2, 3)
print(arr.ndim)   # 2
```

---

<a name="notion-heading-40ad9e129df780ceb50ee3d97c223a05"></a>

### 💡 핵심 요약

- <strong>Google Colab</strong> : 브라우저에서 Python 코드를 실행하는 클라우드 환경
- <strong>NumPy</strong> : 대량의 숫자 데이터를 효율적으로 계산하는 라이브러리
- <strong>ndarray</strong> : NumPy의 핵심 다차원 배열 자료구조
- <strong>Vectorization</strong> : 배열 전체에 연산을 적용해 수치 계산을 효율적으로 처리
- <strong>Shape &amp; Dimension</strong> : 배열의 형태와 차원 확인

<strong>🎯 학습 목표:</strong> Google Colab에서 NumPy 배열을 생성하고, 배열의 형태를 확인하며, 기본적인 수치 연산을 수행할 수 있다.
