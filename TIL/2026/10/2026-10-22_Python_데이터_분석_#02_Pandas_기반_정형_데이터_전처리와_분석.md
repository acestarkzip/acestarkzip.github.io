<!-- notion-to-github-managed -->
<!-- notion-page-id: 409d9e129df780e9bae4ea194a036fb1 -->
<!-- notion-last-edited-time: 2026-11-29T12:29:00.000Z -->

# Python 데이터 분석 #02 | Pandas 기반 정형 데이터 전처리와 분석

> - **날짜 :** 2026-10-22
> - **간단메모 :** Pandas의 DataFrame 구조를 활용해 결측치 처리, 필터링, 그룹화 등 실전 정형 데이터 전처리 과정을 다룹니다.
> - **원본 노션 :** [바로가기 링크](https://app.notion.com/p/Python-02-Pandas-409d9e129df780e9bae4ea194a036fb1)

---

- [📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)](#notion-heading-40ad9e129df7807d9754c26463194fe5)
    - [📕 B. Pandas (2026.10.22 Thu)](#notion-heading-40ad9e129df780b8a072da6bb377fb0d)
        - [📃 a. Pandas 기본](#notion-heading-40ad9e129df780c9aa62d9fe104b501c)
        - [📃 Pandas 주요 문법](#notion-heading-40ad9e129df780368006da9b92e2f60f)
        - [📃 b. Pandas 심화 (groupby, agg, apply)](#notion-heading-40ad9e129df780ed8ca4d6f2459e9c75)
        - [💡 핵심 요약](#notion-heading-40ad9e129df7800a93b5f5d96cb5ef1b)

<a name="notion-heading-40ad9e129df7807d9754c26463194fe5"></a>

# 📚 2주차 Python 데이터 분석 (2026.10.21 Wed ~ 2026.10.23 Fri)

<strong>Total : 3 days</strong>

<a name="notion-heading-40ad9e129df780b8a072da6bb377fb0d"></a>

## 📕 B. Pandas (2026.10.22 Thu)

<a name="notion-heading-40ad9e129df780c9aa62d9fe104b501c"></a>

### 📃 a. Pandas 기본

- <strong>Pandas</strong> : 데이터를 표(Table) 형태로 저장하고 분석·가공하는 Python 라이브러리
- <strong>Series</strong> : 1차원 데이터 구조
- <strong>DataFrame</strong> : 행(Row)과 열(Column)로 구성된 2차원 데이터 구조
- <strong>주요 활용</strong> : 데이터 조회, 필터링, 정렬, 결측치 처리, 통계 분석

```text
import pandas as pd

df = pd.DataFrame({
    "name": ["A", "B", "C"],
    "score": [80, 90, 75]
})

print(df.head())                 # 상위 5행 확인
print(df["score"].mean())        # 평균 계산
print(df[df["score"] >= 80])     # 조건에 맞는 행 조회
```

<a name="notion-heading-40ad9e129df780368006da9b92e2f60f"></a>

### 📃 Pandas 주요 문법

| 문법 | 기능 |
| --- | --- |
| `pd.read_csv("data.csv")` | CSV 파일 불러오기 |
| `df.head()` | 상위 5행 확인 |
| `df.info()` | 열의 자료형 및 데이터 정보 확인 |
| `df.describe()` | 수치형 데이터의 기초 통계 확인 |
| `df.shape` | 행과 열의 개수 확인 |
| `df["컬럼명"]` | 특정 열 선택 |
| `df.loc[]` | 인덱스·레이블 기반 조회 |
| `df.iloc[]` | 정수 위치 기반 조회 |
| `df.isnull().sum()` | 열별 결측치 개수 확인 |
| `df.dropna()` | 결측치가 있는 행 제거 |
| `df.sort_values()` | 특정 열 기준 정렬 |

<a name="notion-heading-40ad9e129df780ed8ca4d6f2459e9c75"></a>

### 📃 b. Pandas 심화 (groupby, agg, apply)

- `groupby()` : 특정 기준으로 데이터를 그룹화
- `agg()` : 그룹별 합계, 평균, 최댓값 등 여러 통계 계산
- `apply()` : 행이나 열 또는 그룹에 사용자 정의 함수를 적용

```text
import pandas as pd

df = pd.DataFrame({
    "team": ["A", "A", "B", "B"],
    "score": [80, 90, 70, 100]
})

# 팀별 평균 점수
print(df.groupby("team")["score"].mean())

# 팀별 평균과 최댓값
print(df.groupby("team")["score"].agg(["mean", "max"]))
```

`apply()`<strong> 예시</strong>

```text
df["bonus_score"] = df["score"].apply(lambda x: x + 5)
```

- `lambda` : 간단한 함수를 한 줄로 작성하는 문법
- 위 코드는 모든 점수에 5점을 더한 새 열을 생성

---

<a name="notion-heading-40ad9e129df7800a93b5f5d96cb5ef1b"></a>

### 💡 핵심 요약

- <strong>Pandas</strong> : 표 형태의 데이터를 조회·가공·분석하는 라이브러리
- <strong>DataFrame</strong> : 행과 열로 구성된 핵심 데이터 구조
- <strong>기본 문법</strong> : 데이터 불러오기, 조회, 필터링, 결측치 확인
- `groupby()` : 기준별 데이터 그룹화
- `agg()` : 그룹별 통계 요약
- `apply()` : 함수로 데이터 변환 및 처리

<strong>🎯 학습 목표:</strong> Pandas로 데이터를 불러오고 정리하며, `groupby()`, `agg()`, `apply()`를 활용해 데이터를 그룹별로 분석할 수 있다.
