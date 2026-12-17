# GEO Evidence

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [한국어](README.ko.md)

**AI 検索は、あなたの製品を必要としている人に勧めていますか？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）は、生成エンジン最適化（GEO）のためのオープンソースの Node.js CLI ツールおよび Agent Skill です。ページのスナップショットと人が確認したモデルの回答を比較し、各推奨が製品の事実と一致しているかを確かめます。自動採点は行わず、指標を算出する前に主張と引用元を人の目で確認する必要があります。[MIT](LICENSE) ライセンスの下で公開されており、著作権表示と許諾表示を残すことで改変や再配布ができます。Node.js 22.14 以上が必要で、セットアップ後は API キーなしでオフラインデモを手元で実行できます。

[公式サイト](https://geo-evidence-y1u.pages.dev/ja/) · [API と手動観察ガイド](https://geo-evidence-y1u.pages.dev/ja/guides/api-vs-manual/) · [ページ監査ガイド](https://geo-evidence-y1u.pages.dev/ja/guides/page-audit/) · [可視性ベースラインガイド](https://geo-evidence-y1u.pages.dev/ja/guides/visibility-baseline/) · [ローカルダッシュボード（英語）](docs/dashboard.md) · [Gemini ベースライン技術記事（英語）](docs/gemini-baseline.md) · [レポート例（英語）](examples/field-notes/report.md) · [CLI ガイド（英語）](docs/cli.md) · [スキルの使い方（英語）](skills/geo-evidence/SKILL.md)

[タスクガイド（英語）](docs/tasks.md) · [変更履歴（英語）](CHANGELOG.md)

## オフラインで試す

ビルド後、`node dist/cli.js demo` を実行すると架空データでオフライン比較を行えます。パッケージをインストール済みの場合は `geo-evidence demo` を使用してください。

Node.js 22.14 以上と npm を用意してください。セットアップ後は API キーなしで、架空の製品を使ったサンプルを手元で実行できます。

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
mkdir -p reports
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o reports/comparison.html
```

`reports/comparison.html` を開きます。全 5 問のうち、1 問は製品名を挙げた質問、3 問は製品が要件を満たすケース、残りの 1 問は要件を満たさないケースです。

| 指標 | 変更前 | 変更後 |
|---|---:|---:|
| 製品への言及 | 2/5 | 5/5 |
| 適切な推奨 | 1/3 | 2/3 |
| 誤った推奨 | 0/1 | 1/1 |

**B5 に注目してください。** Windows ユーザーに Mac 専用アプリを勧めています。しかも、引用元の公式ページにはこの制約が明記されています。この回答は公式サイトの引用と誤った推奨の両方に数えます。

同じ架空の Pineleaf Notes ラウンドに、サンプルのアクセス集計・仮名化アクティビティ・イベントを組み合わせた単一ファイルのローカルダッシュボードも、セットアップ後はオフラインでプレビューできます。

```sh
mkdir -p reports
node dashboard/cli.mjs build --config examples/dashboard/project.json --out reports/dashboard.html --as-of 2026-11-14
```

`reports/dashboard.html` をローカルで開いてください（`--lang ja` で日本語表示に切り替えできます）。生成したダッシュボードは公開しないでください。詳しくは[ローカルダッシュボードガイド（英語）](docs/dashboard.md)を参照してください。

## 自分のサイトで検証する

| 目的 | コマンド | ガイド（英語） |
|---|---|---|
| Web やアプリの回答をオフラインで記録し、バックアップからの再開や `--partial` による未完了ラウンドのインポートができます。 | `record`, `import` | [手動記録（英語）](docs/manual-recording.md) |
| [ダウンロード上限内でサイトマップと子ファイルを確認（英語）](docs/sitemaps.md) | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| 初期 HTML、robots.txt、sitemap.xml、llms.txt を調べる | `audit` | [ページ監査](docs/audit.md) |
| スナップショットの比較、複数ページの監査、ドキュメント応答とレンダリング済み DOM の比較を行う | `diff`、`batch`、`render` | [再検証](docs/retesting.md) |
| 回答を収集し、人が確認した記録を集計する | `collect`、`measure` | [効果測定](docs/measurement.md) |
| 複数のモデルに同じ質問を繰り返し、変化を追う | `matrix`、`trend` | [モデル別の推移](docs/trends.md) |
| 設定の検証（任意のオンライン確認を含む）、手動で保存した観察記録の取り込み、レビュー用プロンプトの準備を行う | `probe`、`import`、`review-plan` | [検索の根拠](docs/collection.md) |
| URL リストのタイムスタンプ付きクロールスナップショットを保存し、技術面の変化をオフラインで再生する | `monitor`、`history` | [クロール監視](docs/monitoring.md) |
| 複数モデル実行前にリクエスト数と想定費用をオフラインで見積もり、上限超過を防ぐ | `matrix --budget` | [マトリクス予算](docs/budget.md) |
| 手動で取り込んだ Web 観察記録と API ラウンドを分けて集計し、サイトの手順を確認する | `import`、`measure` | [API と手動観察](docs/surfaces.md) |
| 確認済みラウンド、一括監査、任意の CSV、オプトインの GitHub スナップショットから非公開のオフラインダッシュボードを生成する | `geo-dashboard sync`、`geo-dashboard build` | [ローカルダッシュボード](docs/dashboard.md) |

毎回、質問、言語、モデル、検索設定をそろえます。採点前に事実と引用元を人の目で確認してください。回答の変化だけでは、原因や売上への影響は判断できません。

キーと回答原文は非公開の場所に保管してください。`matrix --dry-run` でリクエスト数を事前に確認できます。実際の API 呼び出しには料金が発生する場合があります。

[コントリビューションガイド（英語）](CONTRIBUTING.md)

[MIT](LICENSE)
