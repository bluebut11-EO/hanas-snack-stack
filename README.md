# Hana's Snack Stack

하나의 푸드트럭에서 재료를 밀어 합치는 퍼즐 학습 게임 (7–9세, 미국 2–3학년).
같은 재료 두 개를 합치면 다음 재료가 되고(🍞 → 🧀 → 🥬 → 🍅 → 🥓 → 🥚 → 🥪 → 🍔 → 🌮 → 🍕 → 🏆), 새 재료가 나올 때마다 손님이 문제를 들고 옵니다.

## 게임 구성

- **기본 규칙:** 4×4 밀어 합치기. [2048](https://github.com/gabrielecirulli/2048) (MIT License)의 규칙을 가져와 다시 작성했습니다. 라이선스 고지는 `LICENSE` 와 게임 메뉴에 있습니다.
- **손님 문제:** 새 재료를 처음 만들 때, 또는 12번 움직일 때마다 등장합니다.
  - 수학 4종 생성기 (덧셈·뺄셈, 곱셈·나눗셈, 돈·시간, 분수), 각 3단계. 3연속 정답이면 단계가 오릅니다.
  - 영어·과학 직접 작성 문제 24개
  - 약한 과목일수록 자주 나옵니다.
- **보상:** 정답이면 코인을 받고 ↩️ Undo / 🍳 Spatula(재료 하나 치우기) 중 하나를 고릅니다. 12초 안에 맞히면 보너스 코인.
- **오답:** 해설을 보여 주고, 3문제 이상 지난 뒤 복습 문제로 다시 나옵니다. 복습 정답은 코인이 더 많습니다.
- **부모 영역:** 곱셈 문제로 잠금. 과목별 정답률·단계, 최근 7일 문제 수, 최근 오답과 해설, 한 번에 할 수 있는 시간(15/20/30/45분, 제한 없음).
- **저장:** 기기 안에만 저장합니다(서버 없음).
- **조작:** 스와이프, 방향키/WASD, 문제는 1–4 키, U = Undo.

## 바로 해 보기

- **파일로 열기:** `www/index.html` 을 브라우저로 엽니다.
- **Linux Mint에 설치:** `bash install-linux.sh` (지울 때 `bash uninstall-linux.sh`)
- **휴대폰에서 같은 와이파이로:** `python3 -m http.server 8000 -d www` 후 휴대폰에서 `http://<PC IP>:8000`

## GitHub에 올리기 (Linux Mint)

```bash
cd hanas-snack-stack
git init -b main && git add . && git commit -m "Hana's Snack Stack 첫 버전"
gh repo create hanas-snack-stack --public --source=. --push
```

push 하면 자동으로 실행됩니다.

| 작업 | 결과 |
| --- | --- |
| 게임 공개 (`pages.yml`) | `https://bluebut11-eo.github.io/hanas-snack-stack/` (처음 한 번 Settings > Pages > Source: **GitHub Actions**) |
| 안드로이드 테스트 앱 (`android-apk.yml`) | Releases > test-build 의 `hanas-snack-stack.apk` |

## Play 스토어 출시용 빌드 (AAB)

앱 ID: `com.bluebut11.hanassnackstack` (한 번 출시하면 바꿀 수 없습니다)

1. `sudo apt install default-jdk gh && gh auth login` 후 `bash setup-release-key.sh` (키는 `~/android-keys` 에 저장, 꼭 백업)
2. GitHub > Actions > **Play 스토어 출시용 AAB 만들기** > Run workflow
3. Artifacts 의 `.aab` 를 Play Console > 내부 테스트에 업로드

아이폰 앱은 Mac + Xcode 에서 `npm install && npx cap add ios && npx cap open ios`.

## 출시 전 확인할 것 (어린이 앱)

- Google Play **Families 정책**, Apple **Kids 카테고리**: 광고·추적 SDK 없음 (현재 없음), 개인정보처리방침 URL 필요
- 미국 **COPPA**: 아이 정보를 수집하지 않는 구조라 유리합니다 (모든 데이터는 기기 안에만 저장)

게임 파일을 고친 뒤에는 `www/sw.js` 의 `VERSION` 을 올려야 설치한 사람에게 새 버전이 전달됩니다.
