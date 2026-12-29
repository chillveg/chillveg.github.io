/**
 * ============================================================
 * Chillveg 智能相簿設定檔 (config.js)
 * ============================================================
 * 已經預先幫你從 www.chillveg.store 下載並設定好最新產品相片！
 * 提示：你亦可以直接喺網頁左上角「連按 Chillveg 標誌 5 下」開啟店員管理面板，
 * 直接改價錢或者開關「顯示價錢」！
 */
window.KIOSK_CONFIG = {
  // 1. 舖頭基本資料
  shopName: 'Chillveg',
  shopTagline: 'Stay Chill, Eat healthy Veg!',

  // 2. 公司網店網址（按鈕同 QR Code 都會用呢條網址）
  websiteUrl: 'https://www.chillveg.store',
  websiteDisplayText: 'www.chillveg.store',
  websiteButtonText: '瀏覽網店',

  // 3. 聯絡資料（顯示於放大版 QR Code 視窗；唔想顯示可留空 ''）
  whatsapp: '+852 5523 2087',
  instagram: '@chillveg_pw',
  address: '西營盤般咸道38號麗怡大廈地下1號店',

  // 4. 播放與畫面設定
  slideIntervalSeconds: 6,     // 每張相停留秒數（建議 5 - 10 秒）
  transitionMs: 900,           // 淡入淡出轉場速度（毫秒，舊 iPad 建議 800 - 1000）
  displayMode: 'cover',        // 'cover'   = 每張相同一個 Full Screen 填滿全螢幕（預設）
                               // 'contain' = 完整顯示整張相唔裁切
  theme: 'cream',              // 'cream' 奶油米白 | 'sage' 清新綠意 | 'peach' 暖陽杏色 | 'dark' 暗黑畫廊
  showClock: false,            // true = 右上角顯示時間 | false = 隱藏
  showCaption: true,           // true = 左下角顯示相片標題區 | false = 隱藏
  showTitle: true,             // true = 顯示產品名稱 | false = 隱藏產品名稱（可於網頁內即時切換）
  showPrice: true,             // true = 顯示價錢 | false = 隱藏價錢（亦可於網頁內即時切換）
  showQrCorner: true,          // true = 右下角顯示 QR Code | false = 隱藏
  showWebsiteButton: true,     // true = 顯示「瀏覽網店」按鈕 | false = 隱藏

  // 5. 24 小時穩定性保護（針對舊 iPad 記憶體優化）
  adminPin: '2828',            // 店員設定密碼（撳右上角齒輪後輸入）
  idleResumeSeconds: 30,       // 客人按暫停或開咗 QR Code 後，幾多秒無人操作就自動恢復播相
  autoReloadHours: 4,          // 每隔幾多小時自動重新整理頁面（清理記憶體＋自動讀取新相）

  // 6. 相簿相片清單（已從 Chillveg 網站自動下載並整理好）
  photos: [
    {
      src: 'photos/01_VA008.jpg',
      caption: 'VA008',
      price: 'HK$688.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/02_VB103.jpg',
      caption: 'VB103',
      price: 'HK$668.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/03_VB102.jpg',
      caption: 'VB102',
      price: 'HK$438.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/04_VB101.jpg',
      caption: 'VB101',
      price: 'HK$488.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/05_VB096.jpg',
      caption: 'VB096',
      price: 'HK$538.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/06_MVB0426.jpg',
      caption: 'MVB0426',
      price: 'HK$598.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/07_MVB0326.jpg',
      caption: 'MVB0326',
      price: 'HK$880.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/08_MVB0226.jpg',
      caption: 'MVB0226',
      price: 'HK$488.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/09_MVA0126.jpg',
      caption: 'MVA0126',
      price: 'HK$698.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/10_VB098.jpg',
      caption: 'VB098',
      price: 'HK$668.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/11_VB0426.jpg',
      caption: 'VB0426',
      price: 'HK$680.00',
      subtitle: 'Chillveg 精選款式'
    },
    {
      src: 'photos/12_VB0326.jpg',
      caption: 'VB0326',
      price: 'HK$680.00',
      subtitle: 'Chillveg 精選款式'
    }
  ]
};
