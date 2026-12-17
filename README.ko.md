# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · **한국어**

**AI 검색은 제품이 필요한 사람에게 그 제품을 추천할까요?** GEO Evidence([AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence))는 생성형 엔진 최적화(GEO)를 위한 오픈 소스 Node.js CLI 도구이자 Agent Skill입니다. 웹페이지 스냅샷과 사람이 직접 검토한 모델 답변을 비교해 각 추천이 실제 제품 사실과 일치하는지 확인합니다. 자동 채점은 지원하지 않으며 지표를 계산하기 전에 주장과 인용 출처를 사람이 직접 검토해야 합니다. [MIT](LICENSE) 라이선스로 제공되어 저작권 및 허가 표시를 유지하는 조건으로 수정과 재배포가 가능합니다. Node.js 22.14 이상이 필요하며 설치 후에는 API 키 없이 오프라인 데모를 로컬에서 실행할 수 있습니다.

[공식 사이트](https://geo-evidence-y1u.pages.dev/ko/) · [API와 수동 관찰 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/api-vs-manual/) · [페이지 진단 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/page-audit/) · [가시성 베이스라인 가이드](https://geo-evidence-y1u.pages.dev/ko/guides/visibility-baseline/) · [로컬 대시보드(영어)](docs/dashboard.md) · [Gemini 베이스라인 기술 글(영어)](docs/gemini-baseline.md) · [보고서 예시(영어)](examples/field-notes/report.md) · [CLI 가이드(영어)](docs/cli.md) · [스킬 사용법(영어)](skills/geo-evidence/SKILL.md)

[작업 가이드(영어)](docs/tasks.md) · [변경 이력(영어)](CHANGELOG.md)

## 오프라인에서 체험하기

빌드 후 `node dist/cli.js demo`를 실행하면 가상 데이터로 오프라인 비교를 수행할 수 있습니다. 패키지를 설치했다면 `geo-evidence demo`를 사용하세요.

Node.js 22.14 이상과 npm이 필요합니다. 설치를 마치면 API 키 없이 로컬에서 가상의 제품을 다룬 예제를 실행할 수 있습니다.

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
mkdir -p reports
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o reports/comparison.html
```

`reports/comparison.html`을 열어 보세요. 질문 다섯 개 중 하나는 브랜드를 직접 묻는 질문이고, 세 개는 제품이 요구 조건을 충족하는 경우, 나머지 하나는 충족하지 못하는 경우입니다.

| 지표 | 변경 전 | 변경 후 |
|---|---:|---:|
| 제품 언급 | 2/5 | 5/5 |
| 적절한 추천 | 1/3 | 2/3 |
| 잘못된 추천 | 0/1 | 1/1 |

**B5를 살펴보세요.** Windows 사용자에게 Mac 전용 앱을 추천하면서 이 제약이 명시된 공식 페이지를 인용했습니다. 이 답변은 공식 사이트 인용과 잘못된 추천 양쪽에 모두 집계됩니다.

같은 가상의 Pineleaf Notes 라운드에 샘플 분석, 가명 처리된 활동, 이벤트를 결합한 단일 파일 로컬 대시보드도 설치 및 빌드 후 오프라인으로 미리 볼 수 있습니다.

```sh
mkdir -p reports
node dashboard/cli.mjs build --config examples/dashboard/project.json --out reports/dashboard.html --as-of 2026-11-14
```

`reports/dashboard.html`을 로컬에서 열어 확인하세요(`--lang ko`로 한국어 인터페이스를 지정할 수 있습니다). 생성된 대시보드는 공개하지 마세요. 자세한 내용은 [로컬 대시보드 가이드(영어)](docs/dashboard.md)를 참고하세요.

## 내 사이트에서 검증하기

| 목적 | 명령어 | 가이드(영어) |
|---|---|---|
| 웹이나 앱의 답변을 오프라인으로 기록하고 백업에서 이어서 진행하며 `--partial`로 미완료 라운드를 가져올 수 있습니다. | `record`, `import` | [수동 기록(영어)](docs/manual-recording.md) |
| [다운로드 제한 내에서 사이트맵과 하위 파일 확인(영어)](docs/sitemaps.md) | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| 초기 HTML, robots.txt, sitemap.xml, llms.txt 확인 | `audit` | [페이지 진단](docs/audit.md) |
| 스냅샷 비교, 여러 페이지 일괄 진단, 문서 응답과 렌더링된 DOM 비교 | `diff`, `batch`, `render` | [재검증](docs/retesting.md) |
| 답변 수집 및 사람이 검토한 기록 집계 | `collect`, `measure` | [효과 측정](docs/measurement.md) |
| 여러 모델에 같은 질문을 반복하고 변화 추적 | `matrix`, `trend` | [모델별 추이](docs/trends.md) |
| 설정 검증(선택적 온라인 점검 포함), 수동으로 저장한 관찰 기록 가져오기, 검토용 프롬프트 준비 | `probe`, `import`, `review-plan` | [검색 근거](docs/collection.md) |
| URL 목록의 타임스탬프 크롤 스냅샷 저장 및 기술 변화 오프라인 재생 | `monitor`, `history` | [크롤 모니터링](docs/monitoring.md) |
| 다중 모델 매트릭스 실행 전 요청 수와 예상 비용을 오프라인으로 산출하고 한도 초과 차단 | `matrix --budget` | [매트릭스 예산](docs/budget.md) |
| 수동으로 가져온 웹 관찰 기록과 API 라운드를 분리해 집계하고 사이트 워크플로 확인 | `import`, `measure` | [API와 수동 관찰](docs/surfaces.md) |
| 검토된 라운드, 일괄 진단, 선택적 CSV 및 옵트인 GitHub 스냅샷으로 비공개 오프라인 멀티 프로젝트 대시보드 생성 | `geo-dashboard sync`, `geo-dashboard build` | [로컬 대시보드](docs/dashboard.md) |

회차마다 질문, 언어, 모델, 검색 설정을 동일하게 유지하세요. 점수를 매기기 전에 사실과 인용 출처를 직접 확인하세요. 답변의 변화만으로는 원인이나 매출에 미친 영향을 판단할 수 없습니다.

키와 답변 원문은 비공개로 보관하세요. `matrix --dry-run`으로 요청 수를 미리 확인할 수 있습니다. 실제 API 호출에는 비용이 발생할 수 있습니다.

[기여 가이드(영어)](CONTRIBUTING.md)

[MIT](LICENSE)
