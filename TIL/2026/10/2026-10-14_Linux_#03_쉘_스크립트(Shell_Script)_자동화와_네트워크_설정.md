<!-- notion-to-github-managed -->
<!-- notion-page-id: 409d9e129df780f785aae1e834241f93 -->
<!-- notion-last-edited-time: 2026-11-29T12:29:00.000Z -->

# Linux #03 | 쉘 스크립트(Shell Script) 자동화와 네트워크 설정

> - **날짜 :** 2026-10-14
> - **간단메모 :** 반복 작업을 자동화하는 쉘 스크립트 작성법과 서버·로봇 개발 환경에 필수적인 리눅스 네트워크 설정을 다룹니다.
> - **원본 노션 :** [바로가기 링크](https://app.notion.com/p/Linux-03-Shell-Script-409d9e129df780f785aae1e834241f93)

---

- [📚 1주차 Linux (2026.10.12 Mon ~ 2026.10.14 Wed)](#notion-heading-40ad9e129df780468cfbd1b65a7259dc)
    - [📕 C. Linux Shell Script, Network (2026.10.14 Wed)](#notion-heading-40ad9e129df780f7a830d0265e37a4ec)
        - [📃 a. Shell Script (쉘 스크립트)](#notion-heading-40ad9e129df7801c8c2cd21a23269f9e)
        - [📃 b. Variable (변수)](#notion-heading-40ad9e129df78066ac5ad1fba7c38522)
        - [📃 c. Conditional (조건문)](#notion-heading-40ad9e129df7804b8d88dfea692767b0)
        - [📃 d. Loop (반복문)](#notion-heading-40ad9e129df780979e93f26e2ff89e1d)
        - [📃 e. Network (네트워크)](#notion-heading-40ad9e129df78076ba9bc2b34349e070)
        - [📃 f. CRUD (Create, Read, Update, Delete)](#notion-heading-40ad9e129df7809aa6d3f2523f601c46)
        - [📃 g. Automation (자동화)](#notion-heading-40ad9e129df78094a41af61f1df3406e)
        - [💡 핵심 요약](#notion-heading-40ad9e129df7807782fece89320be079)

<a name="notion-heading-40ad9e129df780468cfbd1b65a7259dc"></a>

# 📚 1주차 Linux (2026.10.12 Mon ~ 2026.10.14 Wed) 

<strong>Total : 3 days</strong>

<a name="notion-heading-40ad9e129df780f7a830d0265e37a4ec"></a>

## 📕 C. Linux Shell Script, Network (2026.10.14 Wed)

<a name="notion-heading-40ad9e129df7801c8c2cd21a23269f9e"></a>

### 📃 a. Shell Script (쉘 스크립트)

- <strong>Shell</strong> : 사용자가 입력한 명령어를 해석하고 실행하는 프로그램
- <strong>Shell Script</strong> : 여러 명령어를 파일에 작성하여 순서대로 실행하는 스크립트
- 반복 작업을 자동화하고 시스템 관리에 활용

```text
#!/bin/bash
echo "Hello, Linux!"
pwd
ls
```

- `#!/bin/bash` : Bash로 스크립트를 실행하도록 지정
- `echo` : 문자열이나 값을 출력

<strong>실행 방법</strong>

```text
chmod +x script.sh
./script.sh
```

<a name="notion-heading-40ad9e129df78066ac5ad1fba7c38522"></a>

### 📃 b. Variable (변수)

- <strong>변수</strong> : 데이터나 값을 저장하는 이름
- Bash에서는 `변수명=값` 형태로 선언하며, `=` 앞뒤에 공백을 넣지 않음
- `$변수명` 또는 `${변수명}`으로 값을 사용

```text
name="Robot"
echo "$name"
```

- `name="Robot"` : 변수에 값 저장
- `echo "$name"` : 변수 값 출력
- `$?` : 직전 명령어의 종료 상태 확인 (`0`은 일반적으로 성공)

<a name="notion-heading-40ad9e129df7804b8d88dfea692767b0"></a>

### 📃 c. Conditional (조건문)

- <strong>조건문</strong> : 조건에 따라 서로 다른 명령어를 실행하는 구조
- Bash에서는 `if`, `elif`, `else` 사용

```text
if [ "$1" -gt 10 ]; then
    echo "10보다 큽니다."
else
    echo "10 이하입니다."
fi
```

- `$1` : 스크립트 실행 시 전달한 첫 번째 인자
- `gt` : 숫자가 크다는 의미
- `fi` : `if` 문 종료

<a name="notion-heading-40ad9e129df780979e93f26e2ff89e1d"></a>

### 📃 d. Loop (반복문)

- <strong>반복문</strong> : 같은 작업을 여러 번 실행하는 구조
- `for` : 정해진 대상이나 범위를 반복
- `while` : 조건이 참인 동안 반복

```text
for i in 1 2 3; do
    echo "$i"
done
```

```text
count=1
while [ "$count" -le 3 ]; do
    echo "$count"
    count=$((count + 1))
done
```

<a name="notion-heading-40ad9e129df78076ba9bc2b34349e070"></a>

### 📃 e. Network (네트워크)

- <strong>Network</strong> : 컴퓨터와 장치가 데이터를 주고받는 연결 구조
- <strong>IP Address</strong> : 네트워크에서 장치를 식별하는 주소
- <strong>Port</strong> : 장치 내에서 통신 대상 프로그램을 구분하는 번호
- <strong>DNS</strong> : 도메인 이름을 IP 주소로 변환하는 시스템

| 명령어 | 기능 |
| --- | --- |
| `ip addr` | 네트워크 인터페이스 및 IP 확인 |
| `ping 주소` | 네트워크 연결 확인 |
| `curl 주소` | 서버에 요청을 보내 응답 확인 |
| `ss -tuln` | 열려 있는 TCP/UDP 포트 확인 |
| `hostname` | 컴퓨터 이름 확인 |

```text
ip addr
ping -c 4 google.com
curl -I https://www.google.com
```

<a name="notion-heading-40ad9e129df7809aa6d3f2523f601c46"></a>

### 📃 f. CRUD (Create, Read, Update, Delete)

- <strong>CRUD</strong> : 데이터를 생성·조회·수정·삭제하는 기본 작업
- 파일 관리, 데이터베이스, API 등에서 널리 사용되는 개념

| 작업 | 의미 | Linux 예시 |
| --- | --- | --- |
| Create | 생성 | `touch file.txt` |
| Read | 조회 | `cat file.txt` |
| Update | 수정 | `nano file.txt` |
| Delete | 삭제 | `rm file.txt` |

※ CRUD의 일반적인 약자는 <strong>Create, Read, Update, Delete</strong>입니다. 강의 목차의 `Undo`는 일반적으로 `Update`를 의미하는 것으로 보입니다.

<a name="notion-heading-40ad9e129df78094a41af61f1df3406e"></a>

### 📃 g. Automation (자동화)

- <strong>Automation</strong> : 반복적인 작업을 자동으로 실행하도록 구성하는 것
- Shell Script와 반복문을 활용해 여러 명령어를 한 번에 실행 가능
- `cron` : 특정 시간이나 주기에 맞춰 작업을 실행하는 스케줄러

```text
#!/bin/bash
echo "작업 시작: $(date)"
mkdir -p logs
echo "작업 완료"
```

- `$(date)` : 현재 날짜와 시간을 명령어 결과로 삽입
- `mkdir -p logs` : `logs` 폴더가 없으면 생성

<strong>💡 활용 예시</strong>

- 로그 파일 정리
- 시스템 상태 점검
- 파일 백업
- 개발 환경 초기 설정

---

<a name="notion-heading-40ad9e129df7807782fece89320be079"></a>

### 💡 핵심 요약

- <strong>Shell Script</strong> : 여러 Linux 명령어를 하나의 파일로 실행
- <strong>Variable</strong> : 데이터 저장 및 재사용
- <strong>Conditional &amp; Loop</strong> : 조건에 따른 실행과 반복 작업 구현
- <strong>Network</strong> : IP, 포트, DNS 및 연결 상태 이해
- <strong>CRUD</strong> : 데이터 생성·조회·수정·삭제
- <strong>Automation</strong> : 스크립트와 스케줄러를 활용한 반복 작업 자동화

<strong>🎯 학습 목표:</strong> Shell Script로 변수·조건문·반복문을 활용하고, 기본적인 네트워크 상태를 확인하며, 반복 작업을 자동화할 수 있다.
