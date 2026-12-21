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
window.ASSET_VER = 147;

// ===== 効果音 =====
// SFX_ON を false にすると、音はぜんぶ鳴らない。
// 音はアプリの中で作って鳴らす(ファイルなしで鳴る)。
// 自分で用意した音にしたいときは、mp3 などを assets と同じ場所に置いて、ファイル名を書く。
//   例) tap: "sfx-tap.mp3"   (空 "" のままなら、アプリの中で作った音)
window.SFX_ON = true;
window.SFX_VOLUME = 0.6;      // 0 〜 1

// 端末に保存するときだけの「印刷ずれ風」の加工(アーカイブのコラージュだけ。アルバム・ポストカードとアプリの中の作品はそのまま)
// はじめて来た人に最初から入っている charm(背景が透明な PNG を index.html と同じ場所に置く)
//  ・ファイルが無いものはとばす / title は charm のタイトル(空でもOK)
window.STARTER_CHARMS = [
  { img: "starter-charm-1.png", title: "" },
  { img: "starter-charm-2.png", title: "" },
  { img: "starter-charm-3.png", title: "" },
  { img: "starter-charm-4.png", title: "" },
  { img: "starter-charm-5.png", title: "" }
];

// 起動したときに開く画面('shoot' = すぐ撮影できる画面 / 'home' = ホーム)
window.START_SCREEN = 'shoot';
// 撮影した場所を記録する(false で記録しない)。写真は送らず、地名を調べるときだけ緯度経度を OpenStreetMap に送る
window.RECORD_PLACE = true;

window.PRINT_LOOK = true;      // false にすると加工しない
window.PRINT_SHIFT = 0.5;      // 色の版のずれの大きさ(0.3 でもっと少なめ、1 で多め)
window.PRINT_GRAIN = 0.5;      // 紙の粒の強さ(0 で粒なし、1 で多め)
window.SOUNDS = {
  tap:     "",   // ふつうのボタン(ホームの4つ・ほぞんする・かんせい など)
  soft:    "",   // 小さな選択(タブ・チップ・box のマス・一覧の作品・型ぬき など)
  back:    "",   // もどる・×
  menu:    "",   // メニューをひらく/とじる
  shutter: "",   // カメラのシャッター
  save:    ""    // 保存できたとき(charm を box に入れる・作品を保存・画像ほぞん)
};


// 画像ごとの拡大率(中心を基準に拡大)。基本は空のままでOK。例: homeCharm: 1.1
window.SCALE = {


};

window.ASSETS = {
  // ---- 背景 ----
  // bgPattern: "bg-pattern.png",   // (使わない)全画面に敷いていたチェックの柄

  // ---- ホーム ----
  homeCharm:    "home-charm.png",     // 「CHARM CHARM をあつめる」ボタン(文字込みの画像)
  homeBox:      "home-box.png",       // 「BOX みる」
  homeStudio:   "home-studio.png",    // 「STADIO つくる」
  homeArchive:  "home-archive.png",   // 「ARCHIVE ふりかえる」
  homeLogo:     "home-logo.png",      // ホーム左上のロゴ(無ければ文字の仮ロゴ)
  decoTop:      "deco-top.png",       // ホーム右上の飾り(銀色など)
  decoBottom:   "deco-bottom.png",    // ホーム左下の飾り(青など)
  iconMenu:     "icon-menu.png",      // 右上のハンバーガーメニュー

  

  // ---- CHARM 撮影・切り抜き ----
  iconClose:    "icon-close.png",     // 左上の ×
  blobCharm:    "blob-charm.png",     // 右上の赤い「CHARM」
  btnLibrary:   "btn-library.png",    // カメラ画面:シャッター左の四角(アルバムのアイコン。端末の写真を選ぶ)
  btnShutter:   "btn-shutter.png",    // 赤い丸(シャッター)
  // shapeFrame: "shape-frame.png",  // (使わない)切り抜き画面の形ボタンは、ふつうの赤い枠線で表示
  cropTitleLine:"crop-title-line.png",// 切り抜き画面:「title」の下の線
  // btnCharmBox / menuPopup は使わない(切り抜き画面の「( ほぞんする )」は、色と形だけで表示して、押すと上にのびる)
  cropBg:       "crop-bg.png",        // 切り抜き画面ぜんたいの背景(無ければ赤 #e5435d にざらざら)

  // ---- ハンバーガーメニューの札の枠(文字は上にのる。無ければ白い紙+黒い線) ----
  menuTag:      "menu-tag.png",       // 全部の札で共通の枠

  // ---- STADIO(コラージュ) ----
  btnDone:      "btn-done.png",       // 右上の「かんせい」ボタン(無ければオレンジの紙)
  studioBg:     "studio-bg.png",      // STADIO 画面ぜんたいの背景(青いテクスチャ。無ければ青一色 #7A9DFF)
  // studioPanel / studioTab / studioTabOn は使わない(パネルとタブは色だけで表示)
  btnStudioSave:"btn-studio-save.png",// かんせいのあとの title 確認画面の「ほぞん」ボタン
  studioTitleLine:"studio-title-line.png", // かんせいのあとの title 確認画面の「title:」の下の線

  // ---- 各画面の右上タイトル ----
  blobBox:      "blob-box.png",
  blobStudio:   "blob-studio.png",
  archBg:       "archive-bg.png",     // ARCHIVE 画面ぜんたいの背景(緑のテクスチャなど。1枚を画面いっぱいに拡大。無ければ緑一色)
  btnFurikaeru: "btn-furikaeru.png",  // ARCHIVE 右上の「( ふりかえる )」ボタン(文字込みの画像。無ければ黄色の紙に青い文字)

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
  // frameBoxCard は使わない(記録カードは #e6f4ff の色だけで表示)
  boxPageBg:    "box-page-bg.png",    // BOX 画面ぜんたいの背景(ピンクの織り目など。無ければピンク一色)
  boxCellBg:    "box-bg.png",         // box の1マスずつの背景(ざらざらの紙など。マスごとに敷く。無ければ白にうすい点々)
  titleLine:    "title-line.png",     // box のカードの「title:」の下の線(無ければ点線)
  boxPickBg:    "box-pick-bg.png",    // 「▼ メイン」を押したときの box 選択画面の背景
 
  // ---- ふりかえる(アルバム画像) ----
  frameAlbum:   "frame-album.png",    // 画面に表示するアルバムの枠(ほぞんする画像には入らない)
 
  // ---- ARCHIVE / ふりかえる で共通のボタン・枠(画像が無ければ今の緑の見た目) ----
  chip:         "chip.png",           // えらんでいない時のボタン(All・charm・collage・both・all)
  chipOn:       "chip-on.png",        // えらんでいる時のボタン
  field:        "field.png",          // 入力欄の枠(from・to・box・color)+「このページをほぞん」「すべてほぞん」
  btnMake:      "btn-make.png",       // ふりかえる:アルバムを作るボタン(右側の空いたところ。文字も画像に入れてOK)

  // ---- BOX / ARCHIVE ----
  iconCalendar: "icon-calendar.png",  // BOX 画面のカレンダーボタン
  btnAlbum:     "btn-album.png",      // ARCHIVE:アルバム
  btnSheet:     "btn-sheet.png",      // ARCHIVE:シール
  btnChars:     "btn-chars.png"       // ARCHIVE:キャラクター


};