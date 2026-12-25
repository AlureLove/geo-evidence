# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · **한국어**

**AI 검색은 제품이 필요한 사람에게 그 제품을 추천할까요?** GEO Evidence([AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence))는 생성형 엔진 최적화(GEO)를 위한 오픈 소스 Node.js CLI 도구이자 Agent Skill입니다. 웹페이지 스냅샷과 사람이 직접 검토한 모델 답변을 비교해 각 추천이 실제 제품 사실과 일치하는지 확인합니다. 자동 채점은 지원하지 않으며 지표를 계산하기 전에 주장과 인용 출처를 사람이 직접 검토해야 합니다. [MIT](LICENSE) 라이선스로 제공되어 저작권 및 허가 표시를 유지하는 조건으로 수정과 재배포가 가능합니다. Node.js 22.14 이상이 필요하며, 첫 실행과 오프라인 실제 사례 데모 모두 API 키가 필요 없고 암묵적인 외부 호출을 하지 않습니다.

[공식 사이트](https://geo-evidence-y1u.pages.dev/ko/) · [API와 수동 관찰 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/api-vs-manual/) · [페이지 진단 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/page-audit/) · [가시성 베이스라인 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/visibility-baseline/) · [로컬 대시보드(영어)](docs/dashboard.md) · [Gemini 라운드 A/B 기록(영어)](docs/gemini-baseline.md) · [첫 실행 가이드(영어)](examples/first-run/README.md) · [CLI 가이드(영어)](docs/cli.md) · [스킬 사용법(영어)](skills/geo-evidence/SKILL.md)

[작업 가이드(영어)](docs/tasks.md) · [변경 이력(영어)](CHANGELOG.md)

## 첫 실행 (API 키 불필요)

Node.js 22.14 이상과 npm이 필요합니다. 처음부터 시작하려면 먼저 저장소를 복제해 한 번 빌드한 뒤 아래 단계를 순서대로 실행하세요.

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

### 1. 공개 페이지 온라인 진단

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

`first-audit.html`을 열어 초기 정적 HTML, `robots.txt`, `sitemap.xml`, `llms.txt`를 점검합니다. 이 결과는 페이지가 정적으로 노출하는 내용을 보여 줄 뿐, 검색 색인 등록을 증명하지는 않습니다.

### 2. 실제 웹 답변 1문항 수동 기록 (`B1`)

같은 빌드 디렉터리에서 단일 문항 빈 웹 계획 파일 [`examples/first-run/plan.csv`](examples/first-run/plan.csv)([`examples/self-test/plan.csv`](examples/self-test/plan.csv)의 `B1`, `gemini`/`unknown` 및 `web`/`auto` 설정, 사전 입력된 결과 없음)로 오프라인 기록기를 생성합니다.

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

로컬에서 `first-question.html`을 열고 Gemini 웹의 새 채팅에서 `B1`을 질문한 뒤 실제 답변과 인용 링크를 붙여 넣고, [`LICENSE`](LICENSE)와 대조해 직접 확인하세요(MIT 라이선스이며 저작권 및 허가 표시를 유지하면 수정과 재배포 가능). 안전한 가져오기 단계와 본인 공개 URL·질문으로 반복하는 방법은 [첫 실행 가이드(영어)](examples/first-run/README.md)를 참고하세요.

### 선택 사항: 전역 설치 CLI 사용

전역 설치(`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.1/geo-evidence-0.16.1.tgz`)를 원하면 어느 디렉터리에서나 페이지 진단을 실행할 수 있습니다.

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

`record` 수동 기록은 위 체크아웃의 `examples/first-run/plan.csv`(또는 직접 복사한 빈 계획 CSV)를 사용합니다.

## 실제 사례: 라운드 A vs 라운드 B (오프라인 데모)

위 첫 실행과 별개로, 오프라인 `demo`는 Google Search가 활성화된 Gemini API(`gemini-3.1-flash-lite`)에서 같은 영어 질문 10개 × 각 라운드 새 세션 3회로 수집한 비식별 검토 라벨([`examples/self-test/round-a.csv`](examples/self-test/round-a.csv), [`examples/self-test/round-b.csv`](examples/self-test/round-b.csv))을 집계합니다. 답변 원문은 포함하지 않으며 API 키도 필요하지 않습니다.

같은 빌드 디렉터리에서 실행할 때:

```sh
node dist/cli.js demo -f html -o case.html
```

전역 설치된 CLI(`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.1/geo-evidence-0.16.1.tgz`)를 사용할 때:

```sh
geo-evidence demo -f html -o case.html
```

| 지표 | 라운드 A (`v0.9.0`, 2026-12-14 JST) | 라운드 B (`v0.15.2`, 2026-12-20 JST) |
|---|---:|---:|
| 유효 답변 | 30/30 | 27/30 |
| 브랜드 인식 (`B1`–`B3`) | 0/9 | 3/9 |
| 적절한 추천 (`D1`–`D5`) | 0/15 | 8/12 |
| 정확한 제품 언급 | 0/30 | 11/27 |
| 부정 대조군 오추천 (`N1`–`N2`) | 0/6 | 0/6 |
| 공식 인용 (저장소 또는 사이트) | 0/30 | 12/27 |
| 사실 충족 | 0/15 | 6/15 |
| 검색 실행 관측 (`yes`) | 24/30 | 22/27 |

- 라운드 B의 탐색 질문 3건(`D1` 1차, `D3` 2차, `D5` 2차)은 타임아웃이 발생해 0이 아닌 `error`로 유지했습니다. 나머지 검색 상태(A `6/30`, B `5/27`)는 `unknown`입니다.
- 라운드 B에서 서로 다른 탐색 질문 5개 중 4개에서 최소 1회 적중했고, 적절한 추천 8건 모두 GitHub `docs/v0.7.md`를 인용했습니다. 브랜드 질문에서는 `B2`(Node.js / 오프라인)만 인식되었으며 `B1`(MIT)과 `B3`(수동 검토 필수)는 여전히 놓쳤습니다.
- 라운드 B 구조화 참조 `124`건 중 공식 인용 답변 `12`건에 자사 참조가 `14`건 포함되었습니다(GitHub `13`건, 공식 사이트 도메인 영문 페이지 진단 가이드 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) `1`건). `D1` 3차 답변(`D1-r3`)은 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)를 인용했지만 다른 도구를 추천했으므로 GEO Evidence 추천으로 집계하지 않았습니다. 베이스라인 글만 인용한 답변은 없었습니다.
- 부분 표본(`27/30` vs `30/30`)은 직접 비교할 수 없습니다. 두 라운드 사이에 식별 정보/README, 기능 가이드, 베이스라인 글, npm 릴리스, 색인 및 시점이 모두 달라졌으므로 증감치, 인과관계, 트래픽 주장은 제시하지 않습니다. 전체 기록은 [docs/gemini-baseline.md](docs/gemini-baseline.md)에서 확인하세요.

같은 실제 자가 검증 설정([`examples/self-test/dashboard.json`](examples/self-test/dashboard.json))으로 단일 파일 로컬 대시보드를 오프라인 빌드할 수 있습니다.

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

`dashboard.html`을 로컬에서 열어 확인하세요(`--lang ko`로 한국어 인터페이스를 지정할 수 있습니다). 생성된 대시보드는 공개하지 마세요. 자세한 내용은 [로컬 대시보드 가이드(영어)](docs/dashboard.md)를 참고하세요.

## 워크플로와 작업 가이드

| 목적 | 명령어 | 가이드(영어) |
|---|---|---|
| 웹이나 앱의 답변을 오프라인으로 기록하고 백업에서 이어서 진행하며 `--partial`로 미완료 라운드를 가져오기 | `record`, `import` | [수동 기록](docs/manual-recording.md) |
| 다운로드 제한 내에서 사이트맵과 하위 파일 확인 | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| 초기 HTML, robots.txt, sitemap.xml, llms.txt 확인 | `audit` | [페이지 진단](docs/audit.md) |
| 스냅샷 비교, 여러 페이지 일괄 진단, 문서 응답과 렌더링된 DOM 비교 | `diff`, `batch`, `render` | [재검증](docs/retesting.md) |
| 답변 수집 및 사람이 검토한 기록 집계 | `collect`, `measure` | [효과 측정](docs/measurement.md) |
| 여러 모델에 같은 질문을 반복하고 변화 추적 | `matrix`, `trend` | [모델별 추이](docs/trends.md) |
| 설정 검증(선택적 온라인 점검 포함), 수동으로 저장한 관찰 기록 가져오기, 검토용 프롬프트 준비 | `probe`, `import`, `review-plan` | [검색 근거](docs/collection.md) |
| URL 목록의 타임스탬프 크롤 스냅샷 저장 및 기술 변화 오프라인 재생 | `monitor`, `history` | [크롤 모니터링](docs/monitoring.md) |
| 다중 모델 매트릭스 실행 전 요청 수와 예상 비용을 오프라인으로 산출하고 한도 초과 차단 | `matrix --budget` | [매트릭스 예산](docs/budget.md) |
| 수동으로 가져온 웹 관찰 기록과 API 라운드를 분리해 집계하고 사이트 워크플로 확인 | `import`, `measure` | [API와 수동 관찰](docs/surfaces.md) |
| 검토된 라운드, 일괄 진단, 선택적 CSV 및 옵트인 GitHub 스냅샷으로 비공개 오프라인 멀티 프로젝트 대시보드 생성 | `geo-dashboard sync`, `geo-dashboard build` | [로컬 대시보드](docs/dashboard.md) |

회차마다 질문, 언어, 모델, 검색 설정을 동일하게 유지하세요. 점수를 매기기 전에 사실과 인용 출처를 직접 확인하세요. 답변의 변화만으로는 원인이나 트래픽·매출에 미친 영향을 판단할 수 없습니다.

키와 답변 원문은 비공개로 보관하세요. `matrix --dry-run`으로 요청 수를 미리 확인할 수 있습니다. 실제 API 호출에는 비용이 발생할 수 있습니다.

[기여 가이드(영어)](CONTRIBUTING.md)

[MIT](LICENSE)
