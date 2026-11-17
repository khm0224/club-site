# 운전면허 번호 자동 스캔 테스트 가이드

Windows PowerShell과 Cloudflare Tunnel을 이용해 PC에서 실행 중인 화물잇다에 휴대폰으로 HTTPS 접속하는 방법입니다.
기존 `frontend/vite.config.js`는 수정하지 않고, 화면과 API에 각각 Tunnel을 연결합니다.

## 1. 준비 사항

- 백엔드와 프런트엔드가 로컬에서 정상 실행되는 환경(Java 21, 프로젝트에서 사용하는 Node.js, DB 연결)
- 인터넷에 연결된 PC와 카메라가 있는 휴대폰
- NAVER CLOVA General OCR Invoke URL 및 Secret Key
- PowerShell 터미널 4개

아래 명령은 프로젝트가 `C:\Users\PC\Documents\GitHub\club-site`에 있는 경우입니다.
다른 위치에서 작업하는 팀원은 `cd` 경로를 자신의 프로젝트 위치로 바꾸세요.

Cloudflare Tunnel이 인터넷을 통해 연결하므로 PC와 휴대폰이 같은 Wi-Fi일 필요는 없습니다.
PC는 테스트하는 동안 켜져 있어야 합니다.

## 2. 최초 한 번: cloudflared 설치

PowerShell에서 실행합니다.

```powershell
winget install --id Cloudflare.cloudflared --exact
```

설치 후 VS Code를 완전히 종료했다가 다시 열고 새 터미널에서 확인합니다.

```powershell
cloudflared --version
```

버전이 표시되면 설치 완료입니다. 이미 설치되어 있다면 이 단계는 생략합니다.

## 3. CLOVA 설정 파일 준비

`backend/.env`를 만들고 다음 값을 저장합니다. 이미 설정했다면 그대로 사용합니다.

```dotenv
CLOVA_OCR_URL=https://실제-CLOVA-Invoke-주소/general
CLOVA_OCR_SECRET=실제-Secret-Key
```

- 예시 문자열은 실제 값으로 바꿉니다. URL은 `/general`로 끝나는 HTTPS Invoke URL입니다.
- 파일에서는 값에 따옴표나 `export`를 붙이지 않습니다.
- `backend/.env`는 Git에서 제외되므로 저장소를 새로 받은 팀원은 직접 만들어야 합니다.
- 비밀키는 문서·커밋 메시지·프런트엔드의 `VITE_` 설정에 넣지 않습니다.
- 백엔드를 `backend` 폴더에서 실행하면 `.env`를 자동으로 읽습니다.

## 4. 기존 서버 중지

실행 중인 프런트엔드·백엔드는 각각 해당 터미널에서 `Ctrl + C`로 중지합니다.
IDE에서 실행 중인 백엔드도 중지합니다. 이번 실행에 사용할 5173·8080 포트를 비워 둡니다.

## 5. 터미널 1: 화면용 HTTPS Tunnel

```powershell
cloudflared tunnel --url http://localhost:5173
```

로그에서 다음 형식의 주소를 찾습니다.

```text
https://생성된-화면용-도메인.trycloudflare.com
```

이 주소를 **화면 주소 A**로 기록하고 터미널을 유지합니다.
아직 프런트엔드를 실행하지 않았으므로 이 시점에는 주소를 열어도 페이지가 표시되지 않을 수 있습니다.

## 6. 터미널 2: API용 HTTPS Tunnel

별도 터미널에서 실행합니다.

```powershell
cloudflared tunnel --url http://localhost:8080
```

이번에 출력된 주소를 **API 주소 B**로 기록합니다.

```text
https://생성된-API용-도메인.trycloudflare.com
```

이 터미널도 유지합니다. 이후 설정에 과거 테스트 주소가 아닌, 지금 실행한 Tunnel의 주소를 사용하세요.

## 7. 터미널 3: 백엔드 실행

아래 `https://화면주소A.trycloudflare.com`을 5단계의 실제 화면 주소 A로 교체한 뒤 실행합니다.
끝에 `/`나 회원가입 경로를 붙이지 않습니다.

```powershell
cd C:\Users\PC\Documents\GitHub\club-site\backend

# 이전에 이 터미널에 설정한 CLOVA 값 대신 backend/.env의 값을 사용
Remove-Item Env:CLOVA_OCR_URL, Env:CLOVA_OCR_SECRET -ErrorAction SilentlyContinue

$env:CORS_ORIGINS = 'http://localhost:5173,https://화면주소A.trycloudflare.com'

.\gradlew.bat bootRun
```

로그에서 다음 내용을 확인합니다.

```text
Tomcat started on port 8080
Started BackendApplication
```

`EXECUTING` 상태로 터미널이 유지되는 것이 정상입니다. `PS C:\...>` 입력 프롬프트로 돌아오면 서버가 종료된 것이므로 위쪽 오류 로그를 확인합니다.

## 8. 터미널 4: 프런트엔드 실행

아래 두 값을 실제 Tunnel 주소로 교체합니다.

| 환경변수 | 넣을 값 |
|---|---|
| `VITE_API_URL` | API 주소 B 전체. `https://` 포함, 끝의 `/` 제외 |
| `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` | 화면 주소 A의 도메인만. `https://`와 경로 제외 |

```powershell
cd C:\Users\PC\Documents\GitHub\club-site\frontend

$env:VITE_API_URL = 'https://API주소B.trycloudflare.com'
$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = '화면주소A.trycloudflare.com'

npm.cmd run dev -- --strictPort
```

Vite의 `ready` 메시지와 `http://localhost:5173/`이 표시되면 정상입니다.
`Network: use --host to expose`는 오류가 아닙니다. Tunnel이 localhost에 연결하므로 이 방법에서는 `--host` 옵션이 필요하지 않습니다.

이 터미널에서 설정한 `VITE_API_URL`이 `frontend/.env.local`보다 우선하므로 파일을 수정하지 않아도 됩니다.

## 9. 휴대폰 자동 스캔 테스트

휴대폰 Chrome 또는 Safari에서 화면 주소 A 뒤에 `/signup?role=DRIVER`를 붙여 접속합니다.

```text
https://화면주소A.trycloudflare.com/signup?role=DRIVER
```

1. 기사 회원가입 화면에서 운전면허 번호 입력칸의 카메라 버튼을 누릅니다.
2. 카메라 권한을 허용합니다. 전체 화면 미리보기가 열리는지 확인합니다.
3. 면허증을 인디고색 안내 테두리에 맞추고 번호가 선명하게 보이도록 유지합니다.
4. 별도 스캔 버튼 없이 자동 인식되는지 확인합니다.
5. 성공하면 스캔 화면이 닫히고 면허번호가 입력되는지 확인합니다.
6. 자동 입력된 번호를 직접 수정할 수 있는지, 면허 만료일 등 다른 입력값은 그대로인지 확인합니다.

먼저 종이에 가상 번호 `11-23-456789-01`을 크게 적어 테스트할 수 있습니다.
회원가입을 완료하지 않고도 스캔 기능을 확인할 수 있습니다.

### 자동 인식 동작

- 카메라가 준비된 뒤 1.5초 후 첫 인식을 시도합니다.
- 번호가 명확하지 않으면 이전 요청이 끝난 뒤 2.5초 간격으로 재시도합니다.
- 요청을 동시에 여러 개 보내지 않으며, 페이지가 숨겨져 있으면 새 요청을 보내지 않습니다.
- 연결·설정 오류는 자동 인식을 멈추고 다시 시도할 수 있게 안내합니다.
- 성공하거나 화면을 닫으면 카메라를 종료합니다.

### 추가 확인 항목

| 확인 항목 | 예상 결과 |
|---|---|
| 앨범에서 선명한 번호 사진 선택 | 번호 인식 후 입력칸 자동 입력 |
| 번호가 없는 화면을 카메라로 비춤 | 화면을 유지하며 자동 재시도 |
| 앨범에서 4 MiB 초과 이미지 선택 | 용량 제한 안내 |
| JPG·PNG 이외 형식 선택 | 선택창에서 제한되거나 형식 안내 |
| 스캔 화면의 뒤로가기 모양 닫기 버튼 선택 | 회원가입 화면으로 복귀하고 카메라 종료 |
| 인식 중 닫기 버튼 선택 | 요청 취소 및 카메라 종료 |

지원 형식은 JPG·PNG, 최대 4 MiB입니다. HEIC는 지원하지 않습니다.
스캔 이미지는 인식을 위해 NAVER Cloud로 전송됩니다. 면허번호 인식은 면허 진위·유효성 검증과 별개입니다.

## 10. 오류 해결

| 증상 | 확인 방법 |
|---|---|
| `cloudflared` 명령을 찾을 수 없음 | 설치 후 VS Code·터미널을 다시 열고 `cloudflared --version` 확인 |
| Cloudflare 502 또는 연결 오류 | 해당 Tunnel이 가리키는 로컬 서버 실행 여부와 포트 확인 |
| `Blocked request ... host is not allowed` | 프런트엔드를 실행한 터미널의 허용 호스트가 현재 화면 주소 A의 도메인인지 확인 후 재실행 |
| 화면은 열리지만 API 연결 실패 | `VITE_API_URL`이 현재 API 주소 B인지, 백엔드가 실행 중인지, CORS가 현재 화면 주소 A를 허용하는지 확인 |
| 서버의 CLOVA OCR 설정이 필요하다는 안내 | `backend/.env` 값 및 백엔드 실행 위치 확인 후 재시작 |
| CLOVA 요청 실패 안내 | 실제 URL·비밀키와 CLOVA 서비스 설정 확인 |
| 카메라를 사용할 수 없음 | HTTPS 접속 여부, 브라우저 카메라 권한, 다른 앱의 카메라 사용 여부 확인 |
| 번호를 계속 읽지 못함 | 빛 반사·흔들림을 줄이고 번호가 충분히 크게 나오도록 거리 조절 |
| 5173 또는 8080 포트 사용 중 | 이전에 실행한 해당 서버를 종료하고 다시 실행 |

## 11. 종료 및 다음 실행

테스트 중에는 아래 네 터미널을 모두 유지합니다.

| 터미널 | 프로그램 |
|---|---|
| 1 | 화면용 Tunnel: 5173 |
| 2 | API용 Tunnel: 8080 |
| 3 | Spring Boot 백엔드 |
| 4 | Vite 프런트엔드 |

테스트가 끝나면 각 터미널에서 `Ctrl + C`로 종료합니다.
Tunnel 주소는 외부에서도 접근할 수 있으므로 테스트 링크는 공유 범위를 제한합니다.

다음 실행에서는 다음 사항을 확인하세요.

- Tunnel을 다시 시작하면 주소가 달라질 수 있습니다. 새 주소로 7·8단계 설정을 다시 적용합니다.
- `$env:` 설정은 해당 PowerShell 프로세스에서만 적용됩니다. 새 터미널에는 다시 입력해야 합니다.
- 환경변수는 서버를 실행하기 전에 설정합니다. 변경 후에는 해당 서버를 재시작합니다.
- 명령을 복사할 때 `PS C:\...>`, `>>`, 줄 끝의 불필요한 `\`, `&#x20;`는 넣지 않습니다.
- 기존 Vite 설정은 변경하지 않습니다.

## 12. 개발자용 자동 검사

아래 검사는 실제 CLOVA를 호출하거나 카메라를 사용하지 않습니다.

백엔드 OCR 테스트:

```powershell
cd C:\Users\PC\Documents\GitHub\club-site\backend
.\gradlew.bat test --tests '*LicenseOcr*Test'
```

프런트엔드 빌드 및 변경 파일 검사:

```powershell
cd C:\Users\PC\Documents\GitHub\club-site\frontend
npm.cmd run build
npx.cmd eslint src/components/account/LicenseScanButton.jsx src/pages/SignupPage.jsx src/api/authApi.js
```

OCR 자동 테스트는 대체 응답으로 서버 로직을 검증합니다. 실제 카메라·CLOVA 연동 확인은 9단계로 진행합니다.

## 참고

- [기능 및 API 설명](./license-ocr.md)
- [Cloudflare cloudflared 설치](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)
- [Cloudflare Quick Tunnel](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)
- [Vite 허용 호스트 설정](https://vite.dev/config/server-options#server-allowedhosts)
