# 開発記録

## 2026-12-30　初回検証版

- 空の作業フォルダから開始。公開リポジトリ nyantarou/MHWildsSkillSimulator と Actions 方式の Pages を作成。
- React 19.3.1、TypeScript 7.1.2、Vite 8.4.6、sql.js 1.17.0。依存の確定版は pnpm-lock.yaml を参照。
- src/catalog.ts に対象データを集約。src/search.ts は枠ごとの探索、残り枠の上界による枝刈り、装飾品の使用数と消費コストの記憶、所持護石優先と逆算を実装。Workerで実行し、100万回で打ち切りを明示する。
- SQLite v1 は各テーブルに id と data を保持。復元前のコピーは独立した before-restore.db。OPFS の書き込みAPIがない環境は IndexedDB を利用する。Web Locks による直列化を採用。
- 検索・固定・除外・所持品・比較・条件と構成の保存・SQLiteとJSONの入出力を実装。
- 単体テスト6件、型検査、ビルド、Chromeでの検索と再起動、両形式の復元、破損ファイルの拒否を確認。スマホ幅390pxで横はみ出しを検査。

## データ確認記録

調査対象は[公式 Ver.1.043.00.00](https://store.steampowered.com/news/app/2246340/view/668383840418398841?curator_clanid=41316928&l=japanese)。全レコードの確認日は2026-12-30、状態は公開資料の突合済み・実機未確認。対応範囲は限定的。

- [WildsSim](https://github.com/EXXXI/WildsSim/tree/main/src/SimModel) の WEAPON、EQUIP、DECO、SKILL CSV と [MHDB日本語データ](https://wilds.mhdb.io/ja/armor) の armor、armor/sets、weapons、decorations、skills を照合。ホープの大剣・チャージアックス各5段階、下位とαの各5部位、装飾品7点、技能8種。ホープのセット追加効果は資料上なし。
- [WildsSimの抽選行](https://github.com/EXXXI/WildsSim/blob/main/src/SimModel/MHWilds_COMBO_SHININGCHARM.csv) と GROUP_SHININGCHARM、[Gamerchの抽選仕様](https://gamerch.com/mhwilds/937094) でグループ3・7とC・Gを照合。レア7・8の2技能行、攻撃または見切りLv3と気絶耐性・精霊の加護・ランナーのいずれかLv3を対象にした。各レア度につき枠3パターン、計36通り。
- [MH Wildsスキルシミュ(泣)](https://mhwilds.wiki-db.com/sim/) を比較先に登録。[FAQ](https://mhwilds.wiki-db.com/simfaq_en/) で武器用枠を確認。具体的な候補の突合は次回作業。

## 2026-12-30　公開と所持品管理

- [Pagesの初回配信](https://github.com/nyantarou/MHWildsSkillSimulator/actions/runs/52695742026) 成功。公開URLで検索19件とOPFSの初期化を確認。
- 護石の登録IDを独立させて同一性能の複数登録・複製・編集に対応。初回版の護石は従来のキーを引き続き読み込む。保存済み構成の比較を追加。
- Chromeで護石の複製、削除、再起動、SQLite・JSON復元、破損ファイル拒否を確認。OPFSと、getDirectoryを無効にしたIndexedDB経路の両方で通過。

## 次回の作業

1. 最新版のゲーム内表示と参考シミュレーターで代表構成を確認。差分があれば対象を停止して原因を記録。
2. 残る武器種・防具・技能・装飾品、シリーズ・グループ・特殊条件、可変武器の検証と追加。生成行の拡張は抽選条件・同時付与制約を確認してから行う。
3. 設定の保存、旧版との互換性、復元時の装備・技能・枠の再検証を拡充。
4. IndexedDBへの移行、複数タブ、容量不足、モバイル実機、Safari・Firefoxを検証。大規模データで探索上限と正解率を測定。

変更時は日付、対象版、データ出典、実施したテスト、未解決点を追記する。
