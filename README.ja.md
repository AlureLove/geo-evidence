# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md)

**AI 検索は、あなたの製品を必要としている人に勧めていますか？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）は、生成エンジン最適化（GEO）のためのオープンソースの Node.js CLI ツールおよび Agent Skill です。ページのスナップショットと人が確認したモデルの回答を比較し、各推奨が製品の事実と一致しているかを確かめます。自動採点は行わず、指標を算出する前に主張と引用元を人の目で確認する必要があります。[MIT](LICENSE) ライセンスの下で公開されており、著作権表示と許諾表示を残すことで改変や再配布ができます。Node.js 22.14 以上が必要で、初回手順とオフライン事例デモはいずれも API キー不要で、暗黙の外部通信は行いません。

[公式サイト](https://geo-evidence-y1u.pages.dev/ja/) · [API と手動観察ガイド](https://geo-evidence-y1u.pages.dev/ja/guides/api-vs-manual/) · [ページ監査ガイド](https://geo-evidence-y1u.pages.dev/ja/guides/page-audit/) · [可視性ベースラインガイド](https://geo-evidence-y1u.pages.dev/ja/guides/visibility-baseline/) · [ローカルダッシュボード（英語）](docs/dashboard.md) · [Gemini ラウンド A/B 記録（英語）](docs/gemini-baseline.md) · [初回手順ガイド（英語）](examples/first-run/README.md) · [CLI ガイド（英語）](docs/cli.md) · [スキルの使い方（英語）](skills/geo-evidence/SKILL.md)

[タスクガイド（英語）](docs/tasks.md) · [変更履歴（英語）](CHANGELOG.md)

## 最初に試す手順（API キー不要）

Node.js 22.14 以上と npm を用意します。ゼロから始める場合は、まずリポジトリを取得して 1 回ビルドし、以下の手順を順に実行してください。

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

### 1. 公開ページをオンライン監査する

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

`first-audit.html` を開き、初期の静的 HTML、`robots.txt`、`sitemap.xml`、`llms.txt` を確認します。この結果は静的に公開されている内容を示すものであり、検索エンジンへのインデックス登録を証明するものではありません。

### 2. Web の実際の回答を 1 問手動で記録する（`B1`）

同じビルド済みディレクトリから、1 問だけの空白 Web プラン [`examples/first-run/plan.csv`](examples/first-run/plan.csv)（[`examples/self-test/plan.csv`](examples/self-test/plan.csv) の `B1` を `gemini`/`unknown`、`web`/`auto` で設定し、結果は未記入）でオフライン記録器を生成します。

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

`first-question.html` をローカルで開き、Gemini の Web 版で新しいチャットを開いて `B1` を質問します。実際の回答と引用 URL を貼り付け、[`LICENSE`](LICENSE) と照合して手動で確認します（MIT ライセンスであり、著作権表示と許諾表示を残せば改変・再配布が可能）。安全な取り込み手順や自分の公開 URL・質問で繰り返す方法は[初回手順ガイド（英語）](examples/first-run/README.md)を参照してください。

### 任意：グローバルインストールした CLI を使う場合

グローバルインストール（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.1/geo-evidence-0.16.1.tgz`）を使う場合は、任意のディレクトリから監査を実行できます。

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

`record` の手動記録では、上記チェックアウト内の `examples/first-run/plan.csv`（または自身で用意した空白プラン CSV）を指定します。

## 実測事例：ラウンド A とラウンド B（オフラインデモ）

上記の初回手順とは別に、オフライン `demo` は Google Search を有効にした Gemini API（`gemini-3.1-flash-lite`）で同じ英語 10 問 × 各ラウンド 3 回の新規セッションを実行し、ラベルのみを匿名化・整形した [`examples/self-test/round-a.csv`](examples/self-test/round-a.csv) と [`examples/self-test/round-b.csv`](examples/self-test/round-b.csv) を集計します。回答原文は含まず、API キーも不要です。

同じビルド済みディレクトリから実行する場合：

```sh
node dist/cli.js demo -f html -o case.html
```

グローバルインストール済みの CLI（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.1/geo-evidence-0.16.1.tgz`）を使う場合：

```sh
geo-evidence demo -f html -o case.html
```

| 指標 | ラウンド A（`v0.9.0`、2026-12-14 JST） | ラウンド B（`v0.15.2`、2026-12-20 JST） |
|---|---:|---:|
| 有効な回答 | 30/30 | 27/30 |
| ブランド認識（`B1`–`B3`） | 0/9 | 3/9 |
| 適切な推奨（`D1`–`D5`） | 0/15 | 8/12 |
| 正確な製品言及 | 0/30 | 11/27 |
| 否定対照での誤推奨（`N1`–`N2`） | 0/6 | 0/6 |
| 公式引用（リポジトリまたは公式サイト） | 0/30 | 12/27 |
| 事実カバレッジ | 0/15 | 6/15 |
| 検索実行を確認（`yes`） | 24/30 | 22/27 |

- ラウンド B の発見質問で 3 件がタイムアウト（`D1` 1 回目、`D3` 2 回目、`D5` 2 回目）し、ゼロではなく `error` として保持しています。検索実行の残余（A の `6/30`、B の `5/27`）は `unknown` です。
- ラウンド B では発見質問 5 問中 4 問で少なくとも 1 回ヒットし、適切な推奨 8 件すべてが GitHub の `docs/v0.7.md` を引用しました。ブランド質問で認識されたのは `B2`（Node.js / オフライン体験）のみで、`B1`（MIT）と `B3`（手動レビュー必須）は未達成のままです。
- ラウンド B の構造化参照 `124` 件のうち、公式引用を含む `12` 回答に一次情報への参照が `14` 件ありました（GitHub `13` 件、公式サイトドメインの英語ページ監査ガイド [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) `1` 件）。`D1` の 3 回目（`D1-r3`）は [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) を引用したものの別ツールを推奨しており、GEO Evidence の推奨には含めていません。ベースライン記事のみを引用した回答はありませんでした。
- 欠測を含む標本（`27/30` と `30/30`）は直接比較できません。両ラウンドの間で識別情報・README、機能ガイド、ベースライン記事、npm リリース、検索インデックス、実行時期がいずれも変化しているため、差分や因果・トラフィックの主張は行っていません。詳細は [docs/gemini-baseline.md](docs/gemini-baseline.md) を参照してください。

同じ実測設定（[`examples/self-test/dashboard.json`](examples/self-test/dashboard.json)）で単一ファイルのローカルダッシュボードをオフライン生成できます。

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

`dashboard.html` をローカルで開いてください（`--lang ja` で日本語表示に切り替えできます）。生成したダッシュボードは公開しないでください。詳しくは[ローカルダッシュボードガイド（英語）](docs/dashboard.md)を参照してください。

## ワークフローとタスクガイド

| 目的 | コマンド | ガイド（英語） |
|---|---|---|
| Web やアプリの回答をオフラインで記録し、バックアップからの再開や `--partial` による未完了ラウンドのインポートを行う | `record`、`import` | [手動記録](docs/manual-recording.md) |
| ダウンロード上限内でサイトマップと子ファイルを確認する | `audit`、`batch`、`monitor` | [Sitemap](docs/sitemaps.md) |
| 初期 HTML、robots.txt、sitemap.xml、llms.txt を調べる | `audit` | [ページ監査](docs/audit.md) |
| スナップショットの比較、複数ページの監査、ドキュメント応答とレンダリング済み DOM の比較を行う | `diff`、`batch`、`render` | [再検証](docs/retesting.md) |
| 回答を収集し、人が確認した記録を集計する | `collect`、`measure` | [効果測定](docs/measurement.md) |
| 複数のモデルに同じ質問を繰り返し、変化を追う | `matrix`、`trend` | [モデル別の推移](docs/trends.md) |
| 設定の検証（任意のオンライン確認を含む）、手動で保存した観察記録の取り込み、レビュー用プロンプトの準備を行う | `probe`、`import`、`review-plan` | [検索の根拠](docs/collection.md) |
| URL リストのタイムスタンプ付きクロールスナップショットを保存し、技術面の変化をオフラインで再生する | `monitor`、`history` | [クロール監視](docs/monitoring.md) |
| 複数モデル実行前にリクエスト数と想定費用をオフラインで見積もり、上限超過を防ぐ | `matrix --budget` | [マトリクス予算](docs/budget.md) |
| 手動で取り込んだ Web 観察記録と API ラウンドを分けて集計し、サイトの手順を確認する | `import`、`measure` | [API と手動観察](docs/surfaces.md) |
| 確認済みラウンド、一括監査、任意の CSV、オプトインの GitHub スナップショットから非公開のオフラインダッシュボードを生成する | `geo-dashboard sync`、`geo-dashboard build` | [ローカルダッシュボード](docs/dashboard.md) |

毎回、質問、言語、モデル、検索設定をそろえます。採点前に事実と引用元を人の目で確認してください。回答の変化だけでは、原因やトラフィック・売上への影響は判断できません。

キーと回答原文は非公開の場所に保管してください。`matrix --dry-run` でリクエスト数を事前に確認できます。実際の API 呼び出しには料金が発生する場合があります。

[コントリビューションガイド（英語）](CONTRIBUTING.md)

[MIT](LICENSE)
