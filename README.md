# Quick Rename for Paseo

Paseo에서 워크스페이스와 현재 탭의 표시 이름을 키보드로 바꿀 수 있습니다. 예를 들어 워크스페이스 이름은 `결제 개선`으로, 그 안의 에이전트 탭은 `오류 분석`, 터미널 탭은 `테스트 서버`로 지정할 수 있습니다.

| 기본 단축키 | 동작 |
| --- | --- |
| `Ctrl + Alt + R` | 현재 워크스페이스의 표시 이름 변경 |
| `Ctrl + Alt + N` | 현재 에이전트 또는 터미널 탭의 이름 변경 |
| `Enter` / `Esc` | 이름 변경 창에서 저장 / 취소 |

## 사용법

1. 이름을 바꿀 워크스페이스나 탭을 선택합니다. 화면이 분할되어 있다면 원하는 창을 먼저 클릭합니다.
2. 단축키를 누르면 기존 이름이 선택됩니다. 새 이름을 입력하고 `Enter`를 누릅니다.
3. 단축키를 바꾸려면 **설정 → 단축키**에서 **워크스페이스 이름 변경** 또는 **현재 탭 이름 변경**을 찾습니다.

앞뒤 공백은 저장할 때 제거되며, 빈 이름은 저장할 수 없습니다. 저장에 실패해도 입력한 이름은 유지됩니다.

탭 이름은 해당 에이전트나 터미널에 저장되어 같은 대상을 연 다른 화면에도 반영됩니다. 파일·브라우저 탭은 지원하지 않습니다. 실제 폴더명, 파일명, Git 브랜치명은 변경되지 않습니다.

## 설치 전 확인

- Paseo 앱과 데몬 모두 **0.21.5 이상**이 필요합니다.
- 워크스페이스를 관리하는 컴퓨터(데몬 호스트)에 Git과 Node.js/npm을 준비합니다. 터미널에서 `paseo --version`, `git --version`, `node --version`, `npm --version`으로 확인할 수 있습니다.
- Paseo의 **설정 → 플러그인**에서 대상 호스트의 **플러그인 활성화**를 켭니다. 여러 기기가 같은 데몬에 연결된다면 그 데몬에 한 번만 설치하면 됩니다.

> Paseo 플러그인은 데몬 사용자의 권한으로 실행됩니다. 설치 전 [서버 코드](index.server.ts)와 [플러그인 설정](paseo-plugin.json)을 확인하세요.

## 설치

데몬 호스트에서 플러그인을 보관할 폴더로 이동한 후 다음 명령을 실행합니다.

```sh
git clone https://github.com/Knell999/paseo-quick-rename.git
cd paseo-quick-rename
npm ci --ignore-scripts
npm run typecheck
paseo plugin install .
```

`npm ci`는 탭 이름 변경에 필요한 `@getpaseo/client` 등 `package-lock.json`에 지정된 패키지를 설치합니다. Paseo가 이 폴더에서 플러그인을 직접 불러오므로 설치 후에도 폴더를 유지하세요.

### 설치 확인

```sh
paseo plugin ls quick-rename
```

상태가 `running`이면 에이전트나 터미널 탭에서 `Ctrl + Alt + N`을 눌러 이름 변경 창을 열어 보세요. `Esc`로 닫으면 기존 이름을 유지합니다.

## 업데이트

설치한 `paseo-quick-rename` 폴더에서 실행합니다.

```sh
git pull --ff-only
npm ci --ignore-scripts
npm run typecheck
paseo plugin reload quick-rename
```

## 문제 해결

| 증상 | 확인할 사항 |
| --- | --- |
| `disabled`로 표시됨 | **설정 → 플러그인**에서 플러그인 전체와 **빠른 이름 변경 (Quick Rename)**이 모두 활성화되어 있는지 확인합니다. |
| `failed`로 표시됨 | `paseo plugin logs quick-rename`으로 오류를 확인하고 앱과 데몬의 버전을 확인합니다. |
| 단축키가 작동하지 않음 | **설정 → 단축키**에서 다른 동작과 키 조합이 겹치는지 확인합니다. |
| 워크스페이스 이름은 바뀌지만 탭 이름 저장에 실패함 | 에이전트나 터미널 탭이 열려 있는지 확인합니다. 탭 저장에는 Paseo 홈의 `paseo.pid`에 기록된 `127.0.0.1:포트` 형식의 로컬 데몬 주소가 필요합니다. |

## 개발 및 테스트

소스 폴더에서 개발 의존성을 설치한 뒤 타입 검사와 자동화 테스트를 실행합니다.

```sh
npm ci --ignore-scripts
npm run typecheck
node test.cjs
```

[Paseo 플러그인 공식 문서](https://paseo.sh/docs/plugins)
