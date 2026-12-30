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

## 2026-12-30　技能別の選択と収録範囲の拡張

- 検索条件を攻撃・会心、斬れ味・射撃、防御・耐性、回避・行動、スタミナ、回復・アイテム、シリーズ・グループの7分類に整理。技能名と発動効果で絞り込み、選択済みの条件から個別解除できる。結果は10・20・50件ずつページ送りで表示し、件数をSQLiteに保存する。
- [WildsSimのCSV](https://github.com/EXXXI/WildsSim/tree/main/src/SimModel) と [MHDBの日本語データ](https://wilds.mhdb.io/ja/weapons) を照合し、全14武器種のホープ武器70点、ホープ・アロイα・ドシャグマα／βの防具25点、複合珠を含む装飾品29点を収録。確認日は2026-12-30、実機照合は未実施。
- [防具セット](https://wilds.mhdb.io/ja/armor/sets) と SKILL の条件に基づき、闢獣の力はα・βを合算して2部位で力自慢Ⅰ、4部位で力自慢Ⅱ。毛皮の昂揚と毛皮の誘惑は各3部位で不屈と陽動を発動する。発動技能を検索対象とし、戦闘中の効果量は計算対象外。
- [抽選グループ](https://github.com/EXXXI/WildsSim/blob/main/src/SimModel/MHWilds_GROUP_SHININGCHARM.csv) と [抽選表](https://gamerch.com/mhwilds/937094) で確認したCの3技能とGの13技能を、既存のレア7・8の6枠構成に適用。体術と防御はLv4、他はLv3。計234種の護石を2技能から絞り込んで登録できる。
- 武器枠の事前判定、残り枠の上限計算、逆算時の同条件の再利用を追加。複数の技能を指定した場合も100万回の探索上限を維持し、到達時は部分結果と表示する。
- 型検査・ビルド・単体テスト9件に合格。Chromeの390px幅で技能絞り込み、逆算、表示件数の保存、護石登録、再起動、出力・復元を確認。

## 2026-12-30　武器・防具スキルの区分

- [WildsSimの技能分類](https://github.com/EXXXI/WildsSim/blob/main/src/SimModel/MHWilds_SKILL.csv) に基づき、武器4種、防具18種、シリーズ・グループ3種に分けた。力の解放は防具の火力に配置。区分名での絞り込みに対応し、各区分に必須・追加の列見出しを表示する。

## 2026-12-30　武器と装飾品の拡張、検索処理の分割

- [WildsSimの武器・技能・装飾品CSV](https://github.com/EXXXI/WildsSim/tree/main/src/SimModel) と [MHDBの武器](https://wilds.mhdb.io/ja/weapons)・[装飾品](https://wilds.mhdb.io/ja/decorations)・[スキル](https://wilds.mhdb.io/ja/skills) を照合。src/weaponData.json に追加武器1,030点、武器用の珠295点（単独122点・複合173点）、技能分類と上限を格納。照合対象は武器種・名称・枠・技能とレベル、珠は名称・種別・必要枠・技能とレベル。技能上限も両資料で一致した項目に限定した。
- ホープを含む武器1,100点、防具25点、装飾品312点、スキル86種、鑑定護石234種。可変武器、派生の特定ができない武器、資料差異のある項目は保留。調査対象はVer.1.043.00.00。実機照合は未実施。
- 武器と防具の探索を枠の種類で分け、護石の各枠を対応側に加算。装飾品の組み合わせを再利用し、同じ性能の組み合わせをまとめた後、両側を結合。逆算時は各護石で加点・超過・枠消費を比較して最良の構成を採用。結果はWorkerに保持し、表示ページ分だけを送信する。
- 装備・装飾品の名前と技能による絞り込みを追加。装備ごとの装飾品の配置例と空き枠を表示し、保存構成の読込時に枠・所持数・技能を再検証する。
- 型検査、ビルド、単体テスト10件、Chromeの390px幅で武器・珠の絞り込み、ページ送り、再起動、バックアップと復元を確認。大剣の初期条件は223,040件で探索完了。攻撃Lv5・見切りLv3・ランナーLv3の必須条件と気絶耐性Lv3の追加条件は逆算156件で探索完了。

## 2026-12-30　防具・装飾品の拡張と対象ブラウザ

- 対象ブラウザはChromeとSafari。Safariの検証にはPlaywright WebKitを使用。Safari実機での確認は残る。
- WildsSimのEQUIP・SKILL・DECO CSVとMHDBの日本語データを照合。防具693点、防具用装飾品66点を含む全361点、スキル178種、シリーズ・グループ42種を収録。名称、部位、枠、技能レベル、セット効果の部位数と発動名を照合した。生成手順は scripts/collect-armor.ps1 と scripts/collect-armor-jewels.ps1。資料の版差や実機との差異は未確認。
- 防具探索は同等候補を整理し、最大12,000組を評価する。必須シリーズの必要部位数で枝刈りし、打ち切り時は結果が一部であることを表示する。護石の必要性も未確定として扱う。
- WebKitでOPFSの書き込みが失敗する環境を確認。既存DBを維持し、新規DBで書き込み試験に失敗した場合はIndexedDBへ切り替える。IndexedDBに既存DBがあれば引き続き使用する。
- 単体テスト11件、型検査、ビルド、ChromeとPlaywright WebKitで検索・ページ送り・SQLite/JSON出力と復元・再起動を確認。全装備の完全探索、護石の全生成行、可変武器と特殊発動条件の検証は未完了。

## 次回の作業

1. 最新版のゲーム内表示と参考シミュレーターで代表構成を確認。差分があれば対象を停止して原因を記録。
2. 防具の探索上限に達する条件を分析し、完全探索の検証と高速化を進める。生成行の拡張は抽選条件・同時付与制約を確認してから行う。
3. 武器種・属性ごとの効果発動条件、可変武器、旧版との互換性、復元した構成の詳細検証を拡充。
4. 複数タブ、容量不足、Safari実機を検証。大規模データで探索上限と正解率を測定。

変更時は日付、対象版、データ出典、実施したテスト、未解決点を追記する。
