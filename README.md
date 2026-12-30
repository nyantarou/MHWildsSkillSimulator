# MH Wilds スキルシミュレーター

[公開ページ](https://nyantarou.github.io/MHWildsSkillSimulator/) · [設計・要件](docs/design.md) · [開発記録](docs/progress.md)

モンスターハンターワイルズの非公式ファンツールです。全14武器種の固定性能の武器1,100点、防具693点、装飾品361点と一部の鑑定護石を収録します。対象ブラウザはChromeとSafariです。探索上限に達した場合は結果の完全性を保証できません。

## 開発

Node.js 24 と pnpm 11.25.0 を使用します。

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm test
pnpm build
node tests/browser.js
```

ブラウザテストはビルド済みのアプリを一時プロファイルのChromeで起動します。mainへのpushでGitHub Actionsが検査とPagesへのデプロイを実行します。

## データ

装備・技能・護石の資料は[開発記録](docs/progress.md)に記載しています。WildsSimのデータを参考にした部分の[ライセンス](docs/WildsSim-LICENSE.txt)を同梱しています。
