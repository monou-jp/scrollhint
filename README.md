# ScrollHint

ScrollHint は、スクロール位置に応じて **UI / CTA / ナビゲーション状態** を切り替えるための「後付け・超軽量」ライブラリです。  
依存なし・Vanilla JavaScript 1ファイルで動作し、制作会社 / WordPress / 静的サイトなど既存ページに **差し込むだけ**で使えます。

- 目次（TOC）の現在位置ハイライト（`aria-current` 付与にも対応）
- セクション進入時の CTA 切り替え
- ナビゲーションの状態更新（active 付与）
- 固定ヘッダを考慮したオフセット / オフセット付きスクロール（`scrollTo()`）
- スクロール方向（up / down）の判定
- ページ最下部で短い最終セクションも確実に active 化
- resize / orientationchange / 画像・フォント遅延読み込みによるレイアウト変化へ自動追従
- ページ内のスクロールボックス（`container`）にも対応
- requestAnimationFrame / throttle による軽量最適化

---

## Demo
以下のURLより、実際の動作を確認できるデモページをご覧いただけます。

[https://monou-jp.github.io/scrollhint/](https://monou-jp.github.io/scrollhint/)

ローカルで確認する場合は、`docs/index.html` をブラウザで開いてください。

---

## Install

HTML に 1 行追加するだけで動作します。

```html
<script src="path/to/scrollhint.js" defer></script>
```

初期化は DOMContentLoaded 後に呼び出すのが安全です。

```html
<script>
  window.addEventListener('DOMContentLoaded', function () {
    scrollhint({
      offset: 72,
      sections: [
        { target: "#pricing" }
      ]
    });
  });
</script>
```

バンドラー（webpack / Vite など）からは CommonJS として読み込めます。

```js
const scrollhint = require('scrollhint'); // または import scrollhint from 'scrollhint';
```

> サーバーサイド（SSR）で import してもエラーにはなりません。`window` が無い環境では `scrollhint()` は `null` を返します。

---

## Quick Start

### 1) 目次ハイライト（記事ページ）

```js
scrollhint({
  offset: 72,
  sections: [
    { target: "#intro", applyTo: [{ selector: 'a[href="#intro"]', className: "is-current" }] },
    { target: "#usage", applyTo: [{ selector: 'a[href="#usage"]', className: "is-current" }] },
    { target: "#faq",   applyTo: [{ selector: 'a[href="#faq"]',   className: "is-current" }] }
  ]
});
```

### 2) セクション進入で CTA 切り替え（LP）

```js
function updateCTA(text) {
  var el = document.querySelector('.cta__button');
  if (el) el.textContent = text;
}
function resetCTA() { updateCTA('資料請求'); }

scrollhint({
  offset: 72,
  sections: [
    {
      target: "#pricing",
      onEnter: function () { updateCTA("今すぐ申し込む"); },
      onLeave: function () { resetCTA(); }
    }
  ]
});
```

セクションが多い場合は、グローバルの `onChange` でまとめて書けます。

```js
var labels = { "#pricing": "今すぐ申し込む", "#faq": "質問してみる" };

scrollhint({
  offset: 72,
  sections: ".js-section",
  onChange: function (next, prev) {
    updateCTA((next && labels[next.id]) || "資料請求");
  }
});
```

### 3) セレクタ一括指定 + TOC 自動バインド（推奨）

- セクションに `id` がある
- TOC が `.toc` 配下にある（`a[href="#id"]` 形式）

なら、これだけでハイライトできます。

```js
scrollhint({
  sections: ".js-section",
  offset: 72,
  enterAt: "top",
  bindTOC: true,
  tocSelector: ".toc"
});
```

- `tocSelector` はカンマ区切りで複数指定できます（例：`".toc, .site-nav"`）。
- リンクは `href="#id"` のほか、URL エンコードされたハッシュ（`#%E6%A6%82%E8%A6%81`）や、同じページを指す絶対 URL（`https://example.com/post/#id`）にもマッチします。別ページへのリンクは対象外です。
- active なリンクには `aria-current="location"` が付与されます（`ariaCurrent: false` で無効化）。

#### セクションごとの TOC バインドを上書きしたい場合

セクション要素に `data-scrollhint-toc` を指定します（任意。`bindTOC` が false でも有効）。

```html
<section id="pricing" class="js-section" data-scrollhint-toc=".toc a[data-id='pricing']">
  ...
</section>
```

### 4) スクロールボックス内で使う

```js
scrollhint({
  container: "#sidebar-scroll", // overflow: auto な要素
  sections: "#sidebar-scroll .js-section"
});
```

---

## API

### scrollhint(options) -> instance

```js
var inst = scrollhint({ ... });
```

戻り値 `instance` は以下のメソッドを持ちます。

| メソッド | 説明 |
| --- | --- |
| `destroy()` | 監視解除 + class を掃除。active なセクションの `onLeave` を 1 回だけ呼びます |
| `pause()` / `resume()` | 一時停止 / 再開 |
| `refreshNow()` | 位置を再計測して即時反映 |
| `rebuild([sections])` | セクションを再収集（Ajax などで DOM が差し替わった時）。引数で新しい `sections` を渡すことも可能 |
| `scrollTo(target, { behavior })` | `offset` を考慮してセクションへスクロール。`target` は index / `"#id"` / セレクタ / Element。`behavior` は `"auto"`（既定）/ `"smooth"` |
| `getActive()` | 現在 active のセクション情報を取得（ない場合 null） |

その他：`scrollhint.version` でバージョン文字列を取得できます。

#### 目次クリックでオフセット付きスクロール（例）

```js
var inst = scrollhint({ sections: ".js-section", offset: 72, bindTOC: true, tocSelector: ".toc" });

document.querySelector('.toc').addEventListener('click', function (e) {
  var a = e.target.closest('a[href^="#"]');
  if (!a) return;
  if (inst.scrollTo(decodeURIComponent(a.hash), { behavior: 'smooth' })) e.preventDefault();
});
```

> CSS だけで済ませる場合は、セクションに `scroll-margin-top: 72px;` を指定するのも有効です。

---

## Options

| オプション | 既定値 | 説明 |
| --- | --- | --- |
| `sections` | `[]` | 監視するセクション（下記参照） |
| `offset` | `0` | 固定ヘッダの高さ。数値 / 数値文字列 / `function(){ return number; }` |
| `enterAt` | `"top"` | 判定ライン。`"top"` / `"center"` / `"bottom"` / `0..1` / `"50%"` |
| `activeClass` | `"is-active"` | セクション自身に付与する class（スペース区切りで複数可） |
| `rootClass` | `""` | 有効時に `<html>` へ付与する class |
| `container` | `null` | スクロールする要素（Element / セレクタ）。`null` はウィンドウ |
| `bindTOC` | `false` | TOC リンクの自動バインド |
| `tocSelector` | `""` | TOC のスコープ（カンマ区切りで複数可） |
| `tocClass` | `"is-current"` | TOC リンクに付与する class |
| `ariaCurrent` | `"location"` | TOC リンクに付与する `aria-current` の値。`false` で無効 |
| `activateLastAtBottom` | `true` | ページ最下部に到達したら、見えている最後のセクションを active にする |
| `onEnter(ctx)` | `null` | いずれかのセクションが active になった時 |
| `onLeave(ctx)` | `null` | いずれかのセクションが active から外れた時 |
| `onChange(next, prev)` | `null` | active が切り替わった時（各引数は ctx または null） |
| `onUpdate(ctx)` | `null` | active 継続中のスクロールごと |
| `useRAF` | `true` | scroll を rAF で集約 |
| `throttle` | `50` | `useRAF: false` の時の間引き間隔（ms）。最後の位置は必ず反映されます |
| `detectDirection` | `true` | スクロール方向の判定 |
| `softRefresh` | `true` | DOMContentLoaded / load / 遅延タイマーで再計測（LP の画像/フォント遅延対策） |
| `softRefreshDelay` | `400` | 遅延タイマーの ms |
| `observeResize` | `true` | ResizeObserver でページ・セクションのサイズ変化を検知して再計測 |
| `debug` | `false` | console にログを出力（セレクタ誤り・要素未検出の警告など） |

### sections（必須）
監視するセクションを指定します。以下を受け付けます。

- 配列（推奨）：`[{ target: "#pricing", ... }, ...]`（要素やセレクタ文字列を混在させても OK）
- セレクタ文字列：`".js-section"`
- NodeList / HTMLCollection / Element

#### sections item（配列指定時）

- `target` : selector または Element（必須）
- `id` : ctx.id として渡す値（省略時 `#要素id`）
- `enterClass` : セクション自身に付与する class（省略時 `activeClass`）
- `applyTo` : class を付け替える対象（目次/ナビ/CTA領域など）
    - `{ selector: "..." , className: "..." }`
    - `{ element: someElement, className: "..." }`（NodeList も可）
    - いずれも `ariaCurrent: "true"` などを付けると `aria-current` も切り替えます
- `onEnter(ctx)` : セクションが active になった時
- `onLeave(ctx)` : active から外れた時
- `onUpdate(ctx)` : active 継続中に呼ばれる（任意）

セクション個別のコールバックとグローバルのコールバックは両方呼ばれます（個別 → グローバルの順）。

### offset（固定ヘッダ対策）
固定ヘッダがある場合は必ず指定してください。

```js
scrollhint({
  offset: function () {
    var header = document.querySelector('.site-header');
    return header ? header.offsetHeight : 0;
  },
  sections: ".js-section"
});
```

### enterAt（判定ライン）
どの位置で「そのセクションに入った」とみなすか。

```js
scrollhint({
  enterAt: "center",
  offset: 72,
  sections: ".js-section"
});
```

### onUpdate（進捗表示など）

```js
scrollhint({
  sections: ".js-section",
  offset: 72,
  onUpdate: function (ctx) {
    bar.style.width = (ctx.progress * 100) + '%';
  }
});
```

---

## ctx（コールバック引数）

`onEnter / onLeave / onUpdate / onChange` には以下の情報が渡されます。

- `section` : 対象のセクション要素
- `id` : `#id` 形式（id がない場合は空）
- `index` : `sections` 内の番号
- `direction` : `"up"` / `"down"`
- `scrollY` : 現在のスクロール位置
- `line` : 判定ライン（ドキュメント座標）
- `top` / `bottom` : セクションのドキュメント座標
- `progress` : セクション内進捗（0〜1）

コールバック内で例外が発生しても ScrollHint の内部状態は壊れません（例外は非同期に再送出されるため、コンソールやエラー監視ツールには通常どおり記録されます）。

---

## Fixed header（固定ヘッダ）への注意

固定ヘッダがある場合、判定ラインがズレるため **offset の指定が必須**です。

- `offset: 72` のように px 指定する
- もしくは `offset: function(){ return header.offsetHeight; }` で動的計算する（レスポンシブ向け）

---

## Why not IntersectionObserver?

ScrollHint は判定に IntersectionObserver を使いません（レイアウト変化の検知にのみ ResizeObserver を使用します）。

- 制作現場では「固定ヘッダ下端を判定ラインにする」「方向（up/down）で挙動を変える」など、判定ルールを **明示的に制御**したいケースが多い
- scroll/resize ベースの方が挙動が単純で、説明・デバッグが容易
- 古めの環境でも壊れにくく、サイト事情に左右されにくい

---

## Performance notes

- scroll イベントは requestAnimationFrame（または軽量 throttle）でまとめて処理します
- 位置計算は `refresh()` でキャッシュし、resize/orientationchange/ResizeObserver の通知はフレーム単位でまとめて再計測します
- DOM 変更（class 付与/コールバック実行）は active 切替時中心にして無駄を削減しています

---

## Global override (optional)

1ファイル運用向けに、`window.SCROLLHINT_CONFIG` で設定を上書きできます。  
**`scrollhint()` に渡したオプションよりも優先**されます（テーマ側の初期化をサイト側で上書きする用途）。

```js
window.SCROLLHINT_CONFIG = {
  offset: 80,
  enterAt: "top"
};
```

---

## Development

```sh
npm test          # ヘッドレス Chrome / Edge でテストを実行（Node 22+）
npm run sync-docs # scrollhint.js を docs/ にコピー（GitHub Pages のデモ用）
```

テストは `test/index.html` をブラウザで直接開いても実行できます。  
GitHub Pages は `docs/` のみを公開するため、ライブラリを変更したら `npm run sync-docs` で `docs/scrollhint.js` を更新してください（`npm test` が差分を検出します）。

---

## Changelog / Security

- 変更履歴：[CHANGELOG.md](CHANGELOG.md)
- 脆弱性の報告方法：[SECURITY.md](SECURITY.md)

---

## License

BSD 3-Clause
