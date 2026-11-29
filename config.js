// ============================================================
// 画像の差し替え設定
// 画像ファイルを assets/ フォルダ(または index.html と同じ階層)に入れて、
// 下のファイル名と合わせるだけでOK。無い画像は、自動で仮のシェイプが表示されます。
// 推奨: 背景透過PNG。画像まわりの透明な余白は自動でトリミングされ、
//       index.html の left/top/width/height の枠いっぱいに収まります。
// ============================================================

// 背景の使い方
//   "cover" : 画面いっぱいの1枚絵として敷く(縦横比はそのまま、はみ出た端はトリミング)
//   "tile"  : 小さな柄を繰り返し敷き詰める(1枚ぶんの大きさは BG_TILE で指定)
window.BG_MODE = "cover";

// 画像を差し替えたら、この数字を1つ上げる(iPhone に古い画像が残らないように)
window.ASSET_VER = 10;


// 画像ごとの拡大率(中心を基準に拡大)。基本は空のままでOK。例: homeCharm: 1.1
window.SCALE = {


};

window.ASSETS = {
  // ---- 背景 ----
  bgPattern:    "bg-pattern.png",     // 全画面にタイルで敷く薄い柄

  // ---- ホーム ----
  homeCharm:    "home-charm.png",     // 「CHARM CHARM をあつめる」ボタン(文字込みの画像)
  homeBox:      "home-box.png",       // 「BOX みる」
  homeStudio:   "home-studio.png",    // 「STADIO つくる」
  homeArchive:  "home-archive.png",   // 「ARCHIVE ふりかえる」
  iconMenu:     "icon-menu.png",      // 右上のハンバーガーメニュー

  // ---- 下バナー ----
  navHome:      "nav-home.png",       // ホームに戻る
  navCharm:     "nav-charm.png",      // CHARM(撮影)へ
  navMenu:      "nav-menu.png",       // その他の機能を選ぶ

  // ---- CHARM 撮影・切り抜き ----
  iconClose:    "icon-close.png",     // 左上の ×
  blobCharm:    "blob-charm.png",     // 右上の赤い「CHARM」
  btnLibrary:   "btn-library.png",    // 左下の青い四角(端末の画像を選ぶ)
  btnShutter:   "btn-shutter.png",    // 赤い丸(シャッター)
  shapeFree:    "shape-free.png",     // 形:なぞる
  shapeCircle:  "shape-circle.png",   // 形:まる
  shapeSquare:  "shape-square.png",   // 形:しかく
  shapeTriangle:"shape-triangle.png", // 形:さんかく
  shapeStar:    "shape-star.png",     // 形:ほし
  shapeHex:     "shape-hex.png",      // 形:ろっかく
  btnCharmBox:  "btn-charm-box.png",  // 右下の「+ charm box」
  menuPopup:    "menu-popup.png",     // ギザギザの赤いポップアップ(box選択・メニュー共通)

  // ---- 各画面の右上タイトル ----
  blobBox:      "blob-box.png",
  blobStudio:   "blob-studio.png",
  blobArchive:  "blob-archive.png",

  logoCharm:    "logo-charm.png",     // アルバム画像の右上に入る「CHARM!」ロゴ(無ければ文字で代用)
 
  // ---- 戻るボタン(BOX / ARCHIVE / STADIO / カレンダー / ふりかえる などで共通) ----
  iconBack:     "icon-back.png",
 
  // ---- ARCHIVE ----
  arrowPrev:    "arrow-prev.png",     // カルーセルの ◀
  arrowNext:    "arrow-next.png",     // カルーセルの ▶
  archLine:     "arch-line.png",      // カルーセル下のうねうね線
  frameCarousel:"frame-carousel.png", // カルーセルの黒い手描き枠(正方形)
  frameCard:    "frame-card.png",     // 一覧カードの緑の枠(正方形)
 
  // ---- BOX ----
  boxTri:       "box-tri.png",        // 「▼ main」の三角
  frameBoxCard: "frame-boxcard.png",  // タップで出る記録カードの枠
  boxBg:        "box-bg.png",         // box(黄色い枠)の中の背景。枠いっぱいに敷く(無ければ白)
  titleLine:    "title-line.png",     // box のカードの「title:」の下の線(無ければ点線)
  boxPickBg:    "box-pick-bg.png",    // 「▼ メイン」を押したときの box 選択画面の背景
 
  // ---- ふりかえる(アルバム画像) ----
  frameAlbum:   "frame-album.png",    // アルバム1ページ全体の枠(横長 1220×905 の比率)
 
  // ---- BOX / ARCHIVE ----
  iconCalendar: "icon-calendar.png",  // BOX 画面のカレンダーボタン
  btnAlbum:     "btn-album.png",      // ARCHIVE:アルバム
  btnSheet:     "btn-sheet.png",      // ARCHIVE:シール
  btnChars:     "btn-chars.png"       // ARCHIVE:キャラクター


};