# Changelog

このプロジェクトの主な変更点を記録します。  
書式は [Keep a Changelog](https://keepachangelog.com/ja/1.1.0/) に、バージョン番号は [Semantic Versioning](https://semver.org/lang/ja/) に従います。

## [Unreleased]

## [0.2.0] - 2026-12-23

### Fixed
- デモページ（GitHub Pages）で `../scrollhint.js` が 404 になり動作していなかった問題を修正（`docs/scrollhint.js` を同梱）
- グローバルの `onEnter` / `onLeave` オプションが呼ばれていなかった問題を修正
- `destroy()` 後に softRefresh タイマー / rAF が走り、class が復活する問題を修正
- `destroy()` が active でないセクションの `onLeave` まで呼んでいた問題を修正
- `tocSelector` にカンマ区切りのセレクタ（`".toc, nav"`）を指定すると TOC が正しくバインドされない問題を修正
- `offset` に文字列（`"72"` など）を渡すと判定ラインが壊れる問題を修正
- `sections` に単一の Element や、セレクタ文字列の配列を渡すと無視される問題を修正
- `data-scrollhint-toc` が、配列指定 + `bindTOC: false` の場合に無視される問題を修正
- `useRAF: false`（throttle）時に最後のスクロール位置が反映されないことがある問題を修正
- ページ最下部で、短い最終セクションが active にならない問題を修正（`activateLastAtBottom`）
- コールバックで例外が発生すると内部状態が不整合になる問題を修正
- `enterClass` / `className` にスペース区切りで複数 class を指定すると例外になる問題を修正
- id に `"` などを含む場合や、数字で始まる id（`#1st`）を指定した場合に要素を解決できない問題を修正

### Added
- グローバルコールバック `onChange(next, prev)`
- `container` オプション（ページ内スクロールボックス対応）
- `scrollTo(target, { behavior })`：offset を考慮したスクロール
- `rebuild([sections])`：DOM 差し替え後にセクションを再収集
- `tocClass` / `ariaCurrent` オプション（TOC リンクへの `aria-current` 付与）
- `activateLastAtBottom` オプション
- `observeResize` オプション（ResizeObserver によるレイアウト変化への自動追従）
- softRefresh が DOMContentLoaded / load でも再計測するように
- TOC リンクの URL エンコードされたハッシュ・同一ページの絶対 URL に対応
- ctx に `index` を追加
- `enterAt` に `"50%"` 形式を追加
- CommonJS 対応（`require('scrollhint')`）と SSR 時の安全な読み込み（`window` が無い環境では `scrollhint()` が `null` を返す）
- `scrollhint.version`
- ヘッドレスブラウザによるテスト（`npm test`）
- `package.json` / `CHANGELOG.md` / `SECURITY.md`
- デモページに v0.2 の新機能・API / オプション一覧・スクロールボックスのデモ・読了プログレスバーを追加

### Changed
- ページ最下部では、見えている最後のセクションが active になるように（`activateLastAtBottom: false` で従来の動作）
- 自動バインドされた TOC リンクに `aria-current="location"` を付与するように（`ariaCurrent: false` で従来の動作）
- ctx の `progress` を 0〜1 にクランプ
- resize / orientationchange 時の再計測を rAF にまとめるように
- デモページの Bootstrap を 5.3.3 に更新

### Security
- `window.SCROLLHINT_CONFIG` の `__proto__` / `constructor` / `prototype` キーを無視するように
- デモページの CDN 読み込みに SRI（`integrity`）を付与
- デモページの外部リンクに `rel="noopener"` を付与

## [0.1.0] - 2026-01-30

### Added
- 初回リリース

[Unreleased]: https://github.com/monou-jp/scrollhint/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/monou-jp/scrollhint/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/monou-jp/scrollhint/releases/tag/v0.1.0
