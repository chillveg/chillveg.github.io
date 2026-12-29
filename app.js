/**
 * ============================================================
 * Chillveg 24 小時智能相簿引擎 (嚴格 ES5，專為舊 iPad 優化)
 * 支援：雙層緩衝、離線 QR Code、店員密碼鎖 (2828)、
 *       一鍵掃描網店圖片、刪除圖片、即時改價與顯示價錢開關
 * ============================================================
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'chillveg_kiosk_overrides_v2';
  var cfg = window.KIOSK_CONFIG || {};
  var rawPhotos = cfg.photos || [];

  // 正規化預設相片清單
  var defaultPhotos = [];
  var i;
  for (i = 0; i < rawPhotos.length; i++) {
    if (typeof rawPhotos[i] === 'string') {
      defaultPhotos.push({ src: rawPhotos[i], caption: '', price: '', subtitle: '' });
    } else if (rawPhotos[i] && rawPhotos[i].src) {
      defaultPhotos.push({
        src: rawPhotos[i].src,
        caption: rawPhotos[i].caption || '',
        price: rawPhotos[i].price || '',
        subtitle: rawPhotos[i].subtitle || ''
      });
    }
  }

  function clonePhotos(list) {
    var out = [];
    var idx;
    for (idx = 0; idx < list.length; idx++) {
      out.push({
        src: list[idx].src || '',
        caption: list[idx].caption || '',
        price: list[idx].price || '',
        subtitle: list[idx].subtitle || ''
      });
    }
    return out;
  }

  // 實際播放清單與設定
  var photos = clonePhotos(defaultPhotos);
  var deletedKeys = {};
  var showTitle = (cfg.showTitle !== false);
  var showPrice = (cfg.showPrice !== false);
  var slideIntervalSec = Math.max(2, Number(cfg.slideIntervalSeconds) || 6);
  var displayMode = (cfg.displayMode === 'cover') ? 'cover' : 'contain';
  var currentTheme = cfg.theme || 'cream';

  function getPhotoKey(item) {
    if (!item) return '';
    return String(item.caption || item.src || '').toUpperCase();
  }

  function isValidTheme(t) {
    return t === 'cream' || t === 'sage' || t === 'peach' || t === 'dark';
  }
  if (!isValidTheme(currentTheme)) currentTheme = 'cream';

  function loadLocalOverrides() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.showTitle === 'boolean') {
        showTitle = parsed.showTitle;
      }
      if (parsed && typeof parsed.showPrice === 'boolean') {
        showPrice = parsed.showPrice;
      }
      if (parsed && Number(parsed.slideIntervalSeconds) >= 2) {
        slideIntervalSec = Number(parsed.slideIntervalSeconds);
      }
      if (parsed && (parsed.displayMode === 'contain' || parsed.displayMode === 'cover')) {
        displayMode = parsed.displayMode;
      }
      if (parsed && isValidTheme(parsed.theme)) {
        currentTheme = parsed.theme;
      }
      if (parsed && parsed.deletedKeys && typeof parsed.deletedKeys === 'object') {
        deletedKeys = parsed.deletedKeys;
      }
      if (parsed && parsed.photos && parsed.photos.length > 0) {
        photos = clonePhotos(parsed.photos);
      }
    } catch (e) {}
  }

  function saveLocalOverrides() {
    try {
      var payload = {
        showTitle: showTitle,
        showPrice: showPrice,
        slideIntervalSeconds: slideIntervalSec,
        displayMode: displayMode,
        theme: currentTheme,
        deletedKeys: deletedKeys,
        photos: photos
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearLocalOverrides() {
    showTitle = (cfg.showTitle !== false);
    showPrice = (cfg.showPrice !== false);
    slideIntervalSec = Math.max(2, Number(cfg.slideIntervalSeconds) || 6);
    displayMode = (cfg.displayMode === 'cover') ? 'cover' : 'contain';
    currentTheme = isValidTheme(cfg.theme) ? cfg.theme : 'cream';
    deletedKeys = {};
    photos = clonePhotos(defaultPhotos);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  var intervalMs = slideIntervalSec * 1000;
  var transitionMs = Math.max(200, Number(cfg.transitionMs) || 900);
  var idleResumeMs = Math.max(10, Number(cfg.idleResumeSeconds) || 30) * 1000;
  var autoReloadMs = (Number(cfg.autoReloadHours) || 0) * 3600 * 1000;

  // DOM 參照
  var appEl = document.getElementById('app');
  var slideA = document.getElementById('slide-a');
  var slideB = document.getElementById('slide-b');
  var brandBoxEl = document.getElementById('brand-box');
  var brandNameEl = document.getElementById('brand-name');
  var brandTaglineEl = document.getElementById('brand-tagline');
  var statusPillEl = document.getElementById('status-pill');
  var statusTextEl = document.getElementById('status-text');
  var clockEl = document.getElementById('clock-box');
  var toastEl = document.getElementById('toast');
  var zoomResetBtn = document.getElementById('zoom-reset-btn');
  var captionWrapEl = document.getElementById('caption-wrap');
  var captionEl = document.getElementById('slide-caption');
  var subtitleEl = document.getElementById('slide-subtitle');
  var counterEl = document.getElementById('slide-counter');
  var btnCatalog = document.getElementById('btn-catalog');
  var btnCatalogCount = document.getElementById('btn-catalog-count');
  var catalogModal = document.getElementById('catalog-modal');
  var catalogBackdrop = document.getElementById('catalog-backdrop');
  var catalogSubtitle = document.getElementById('catalog-subtitle');
  var catalogCloseBtn = document.getElementById('catalog-close-btn');
  var catalogGrid = document.getElementById('catalog-grid');
  var btnWebsite = document.getElementById('btn-website');
  var btnWebsiteLabel = document.getElementById('btn-website-label');
  var btnWebsiteUrl = document.getElementById('btn-website-url');
  var qrCardBtn = document.getElementById('qr-card-btn');
  var qrMiniWrap = document.getElementById('qr-mini-wrap');
  var progressFill = document.getElementById('progress-fill');

  var zonePrev = document.getElementById('zone-prev');
  var zoneToggle = document.getElementById('zone-toggle');
  var zoneNext = document.getElementById('zone-next');
  var btnPrev = document.getElementById('btn-prev');
  var btnNext = document.getElementById('btn-next');
  var touchLayer = document.getElementById('touch-layer');

  var qrModal = document.getElementById('qr-modal');
  var qrModalBackdrop = document.getElementById('qr-modal-backdrop');
  var modalShopName = document.getElementById('modal-shop-name');
  var modalShopTagline = document.getElementById('modal-shop-tagline');
  var qrLargeWrap = document.getElementById('qr-large-wrap');
  var modalUrlText = document.getElementById('modal-url-text');
  var modalContact = document.getElementById('modal-contact');
  var modalOpenSite = document.getElementById('modal-open-site');
  var modalCloseBtn = document.getElementById('modal-close-btn');
  var modalCountdown = document.getElementById('modal-countdown');

  // 店員管理面板 DOM
  var btnSettings = document.getElementById('btn-settings');
  var pinModal = document.getElementById('pin-modal');
  var pinBackdrop = document.getElementById('pin-backdrop');
  var pinDotsEl = document.getElementById('pin-dots');
  var pinErrorEl = document.getElementById('pin-error');
  var pinKeypadEl = document.getElementById('pin-keypad');
  var pinCancelBtn = document.getElementById('pin-cancel-btn');
  var adminModal = document.getElementById('admin-modal');
  var adminBackdrop = document.getElementById('admin-backdrop');
  var adminCloseX = document.getElementById('admin-close-x');
  var adminTitleToggle = document.getElementById('admin-title-toggle');
  var adminPriceToggle = document.getElementById('admin-price-toggle');
  var adminThemeGroup = document.getElementById('admin-theme-group');
  var adminSpeedGroup = document.getElementById('admin-speed-group');
  var adminModeGroup = document.getElementById('admin-mode-group');
  var adminScanBtn = document.getElementById('admin-scan-btn');
  var adminScanStatus = document.getElementById('admin-scan-status');
  var adminPhotoList = document.getElementById('admin-photo-list');
  var adminSaveBtn = document.getElementById('admin-save-btn');
  var adminResetBtn = document.getElementById('admin-reset-btn');
  var adminCancelBtn = document.getElementById('admin-cancel-btn');

  // 狀態變數
  var currentIndex = -1;
  var activeLayerIsA = true;
  var isPaused = false;
  var isZoomed = false;
  var zoomScale = 1;
  var panX = 0;
  var panY = 0;
  var zoomIdleTimer = null;
  var isModalOpen = false;
  var isCatalogOpen = false;
  var catalogIdleTimer = null;
  var isPinOpen = false;
  var isAdminOpen = false;
  var pinBuffer = '';
  var requiredPin = String(cfg.adminPin || '2828');
  var draftShowTitle = true;
  var draftShowPrice = true;
  var draftIntervalSec = 6;
  var draftDisplayMode = 'contain';
  var draftTheme = 'cream';
  var draftPhotos = [];
  var draftDeletedKeys = {};
  var slideTimer = null;
  var idleResumeTimer = null;
  var modalCountdownTimer = null;
  var modalSecondsLeft = 0;
  var toastTimer = null;
  var consecutiveErrors = 0;
  var progressStartTime = 0;
  var progressRafTimer = null;

  var brandTapCount = 0;
  var brandTapTimer = null;

  // 輔助函式
  function addClass(el, cls) {
    if (!el) return;
    if ((' ' + el.className + ' ').indexOf(' ' + cls + ' ') === -1) {
      el.className = (el.className ? el.className + ' ' : '') + cls;
    }
  }

  function removeClass(el, cls) {
    if (!el) return;
    el.className = (' ' + el.className + ' ').replace(' ' + cls + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.innerHTML = msg;
    addClass(toastEl, 'visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      removeClass(toastEl, 'visible');
    }, 2400);
  }

  function renderCurrentCaption() {
    if (cfg.showCaption === false || currentIndex < 0 || !photos[currentIndex]) return;
    var item = photos[currentIndex];
    var effPrice = item.price || '';
    var subText = item.subtitle || '';

    if (showTitle) {
      captionEl.innerHTML = escapeHtml(item.caption || '');
      removeClass(captionEl, 'hidden');
    } else {
      captionEl.innerHTML = '';
      addClass(captionEl, 'hidden');
    }

    if (showPrice && effPrice) {
      subtitleEl.innerHTML = escapeHtml(subText ? (subText + '・' + effPrice) : effPrice);
    } else if (showTitle) {
      subtitleEl.innerHTML = escapeHtml(subText);
    } else {
      subtitleEl.innerHTML = '';
    }
  }

  function fitSinglePhoto(imgEl) {
    if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;
    var vw = window.innerWidth || 1024;
    var vh = window.innerHeight || 768;
    var isPortrait = vh > vw;

    // 計算安全顯示空間（避開頂部 Logo 列同底部資訊／QR 列）
    var topPad = isPortrait ? Math.round(vh * 0.11) : Math.round(vh * 0.12);
    var botPad = isPortrait ? Math.round(vh * 0.24) : Math.round(vh * 0.18);
    var sidePad = isPortrait ? Math.round(vw * 0.05) : Math.round(vw * 0.07);

    if (topPad < 74) topPad = 74;
    if (botPad < 135) botPad = 135;
    if (sidePad < 20) sidePad = 20;

    var availW = Math.max(180, vw - sidePad * 2);
    var availH = Math.max(180, vh - topPad - botPad);

    // 按相片原始長闊比自動等比例放大或縮小，絕不變形、絕不裁切
    var imgRatio = imgEl.naturalWidth / imgEl.naturalHeight;
    var boxRatio = availW / availH;
    var fitW, fitH;
    if (imgRatio > boxRatio) {
      fitW = availW;
      fitH = availW / imgRatio;
    } else {
      fitH = availH;
      fitW = availH * imgRatio;
    }

    imgEl.style.width = Math.round(fitW) + 'px';
    imgEl.style.height = Math.round(fitH) + 'px';
    imgEl.style.maxWidth = 'none';
    imgEl.style.maxHeight = 'none';

    var cell = imgEl.parentNode;
    if (cell && cell.style) {
      cell.style.paddingTop = topPad + 'px';
      cell.style.paddingBottom = botPad + 'px';
      cell.style.paddingLeft = sidePad + 'px';
      cell.style.paddingRight = sidePad + 'px';
    }
  }

  function applyResponsiveUI() {
    var vw = window.innerWidth || 1024;
    var vh = window.innerHeight || 768;
    var shortSide = Math.min(vw, vh);
    var isPortrait = vh > vw;

    // 根據螢幕短邊計算等比例縮放係數（以 768px 傳統 iPad 為 1.0 基準）
    var uiScale = shortSide / 768;
    if (uiScale < 0.68) uiScale = 0.68;
    if (uiScale > 1.32) uiScale = 1.32;

    // QR Code 尺寸跟螢幕自動微調（確保手機直屏唔逼爆，大 Mon 又夠大好掃）
    var qrSize = Math.round(142 * uiScale);
    if (vw <= 480) qrSize = Math.min(qrSize, 96);
    else if (vw <= 780) qrSize = Math.min(qrSize, 122);
    if (qrSize < 84) qrSize = 84;
    if (qrSize > 176) qrSize = 176;

    if (qrMiniWrap) {
      qrMiniWrap.style.width = qrSize + 'px';
      qrMiniWrap.style.height = qrSize + 'px';
      var qrInner = qrMiniWrap.firstChild;
      if (qrInner && qrInner.style) {
        qrInner.style.width = qrSize + 'px';
        qrInner.style.height = qrSize + 'px';
      }
    }

    // 品牌 Logo 與字體自動等比例縮放
    var brandLogo = document.getElementById('brand-logo');
    var logoSize = Math.round(52 * uiScale);
    if (logoSize < 38) logoSize = 38;
    if (logoSize > 68) logoSize = 68;
    if (brandLogo) {
      brandLogo.style.width = logoSize + 'px';
      brandLogo.style.height = logoSize + 'px';
    }

    if (captionEl) {
      captionEl.style.fontSize = Math.round(25 * uiScale) + 'px';
    }
    if (subtitleEl) {
      subtitleEl.style.fontSize = Math.round(15 * uiScale) + 'px';
    }

    // 底部左側文字自動避開右側按鈕＋QR 卡片闊度
    var bottomLeft = document.querySelector('.bottom-left');
    if (bottomLeft) {
      if (isPortrait && vw <= 780) {
        bottomLeft.style.right = '16px';
        bottomLeft.style.bottom = (qrSize + 62) + 'px';
      } else {
        bottomLeft.style.right = (qrSize + 350) + 'px';
        bottomLeft.style.bottom = '14px';
      }
    }
  }

  function updateFrameBounds() {
    applyResponsiveUI();
    var imgs = document.querySelectorAll('.slide-photo');
    var k;
    for (k = 0; k < imgs.length; k++) {
      fitSinglePhoto(imgs[k]);
    }
  }

  function applyDisplayMode() {
    if (displayMode === 'cover') {
      addClass(appEl, 'mode-cover');
    } else {
      removeClass(appEl, 'mode-cover');
    }
    updateFrameBounds();
  }

  function applyTheme(themeName) {
    var t = isValidTheme(themeName) ? themeName : 'cream';
    removeClass(appEl, 'theme-light');
    removeClass(appEl, 'theme-cream');
    removeClass(appEl, 'theme-sage');
    removeClass(appEl, 'theme-peach');
    removeClass(appEl, 'theme-dark');
    addClass(appEl, 'theme-' + t);
    if (t !== 'dark') {
      addClass(appEl, 'theme-light');
    }
  }

  // 1. 套用設定到介面
  function applyConfigUI() {
    var shopName = cfg.shopName || 'Chillveg';
    var shopTagline = cfg.shopTagline || '';
    var websiteUrl = cfg.websiteUrl || 'https://www.chillveg.store';
    var websiteDisplay = cfg.websiteDisplayText || websiteUrl.replace(/^https?:\/\//, '');
    var websiteBtnText = cfg.websiteButtonText || '瀏覽網店';

    document.title = shopName + ' 智能相簿';
    brandNameEl.innerHTML = escapeHtml(shopName);
    brandTaglineEl.innerHTML = escapeHtml(shopTagline);
    if (!shopTagline) {
      addClass(brandTaglineEl, 'hidden');
    }

    intervalMs = slideIntervalSec * 1000;
    applyDisplayMode();
    applyTheme(currentTheme);

    var trValue = 'opacity ' + (transitionMs / 1000) + 's ease-in-out';
    slideA.style.webkitTransition = trValue;
    slideA.style.transition = trValue;
    slideB.style.webkitTransition = trValue;
    slideB.style.transition = trValue;

    if (cfg.showClock === false) {
      addClass(clockEl, 'hidden');
    }
    if (cfg.showCaption === false) {
      addClass(captionWrapEl, 'hidden');
    }

    if (btnCatalogCount) {
      btnCatalogCount.innerHTML = '共 ' + photos.length + ' 款';
    }

    btnWebsite.href = websiteUrl;
    btnWebsiteLabel.innerHTML = escapeHtml(websiteBtnText);
    btnWebsiteUrl.innerHTML = escapeHtml(websiteDisplay);
    if (cfg.showWebsiteButton === false) {
      addClass(btnWebsite, 'hidden');
    }

    modalShopName.innerHTML = escapeHtml(shopName);
    modalShopTagline.innerHTML = escapeHtml(shopTagline);
    modalUrlText.innerHTML = escapeHtml(websiteUrl);
    modalOpenSite.href = websiteUrl;

    var contactLines = [];
    if (cfg.whatsapp) contactLines.push('WhatsApp：' + escapeHtml(cfg.whatsapp));
    if (cfg.instagram) contactLines.push('Instagram：' + escapeHtml(cfg.instagram));
    if (cfg.address) contactLines.push('門市地址：' + escapeHtml(cfg.address));
    if (contactLines.length > 0) {
      modalContact.innerHTML = contactLines.join('<br>');
    } else {
      addClass(modalContact, 'hidden');
    }

    if (cfg.showQrCorner === false) {
      addClass(qrCardBtn, 'hidden');
    }

    if (window.SimpleQR) {
      try {
        window.SimpleQR.render(qrMiniWrap, websiteUrl, 160);
        window.SimpleQR.render(qrLargeWrap, websiteUrl, 220);
      } catch (e) {
        addClass(qrCardBtn, 'hidden');
      }
    }

    // 產生 QR Code 後再做一次等比例縮放，確保畫布同白框 100% 貼合
    updateFrameBounds();
  }

  // 2. 時鐘更新
  function updateClock() {
    if (cfg.showClock === false) return;
    var now = new Date();
    clockEl.innerHTML = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  }

  // 3. 進度條動畫
  function startProgressBar() {
    stopProgressBar();
    progressStartTime = (new Date()).getTime();
    progressFill.style.webkitTransition = 'none';
    progressFill.style.transition = 'none';
    progressFill.style.width = '0%';
    // 強制重排後再開啟平滑過渡，避免進度條倒退動畫
    void progressFill.offsetWidth;
    progressFill.style.webkitTransition = 'width 0.45s linear';
    progressFill.style.transition = 'width 0.45s linear';
    progressRafTimer = setInterval(function () {
      if (isPaused || isZoomed || isModalOpen || isCatalogOpen || isAdminOpen || isPinOpen) return;
      var elapsed = (new Date()).getTime() - progressStartTime;
      var pct = Math.min(100, (elapsed / intervalMs) * 100);
      progressFill.style.width = pct.toFixed(1) + '%';
    }, 500);
  }

  function stopProgressBar() {
    if (progressRafTimer) {
      clearInterval(progressRafTimer);
      progressRafTimer = null;
    }
  }

  // 4. 預載下一張相片
  function preloadIndex(idx) {
    if (!photos.length) return;
    var target = photos[(idx + photos.length) % photos.length];
    if (!target) return;
    var img = new Image();
    img.src = target.src;
  }

  // 4b. 兩指放大與拖曳控制
  function getActiveSlideImage() {
    var activeLayer = activeLayerIsA ? slideA : slideB;
    return activeLayer ? activeLayer.querySelector('.slide-image') : null;
  }

  function clampPan() {
    var maxX = ((zoomScale - 1) * window.innerWidth) * 0.55;
    var maxY = ((zoomScale - 1) * window.innerHeight) * 0.55;
    if (panX > maxX) panX = maxX;
    if (panX < -maxX) panX = -maxX;
    if (panY > maxY) panY = maxY;
    if (panY < -maxY) panY = -maxY;
  }

  function applyZoomTransform(animate) {
    var imgEl = getActiveSlideImage();
    if (!imgEl) return;
    if (animate) {
      addClass(imgEl, 'zoom-anim');
    } else {
      removeClass(imgEl, 'zoom-anim');
    }
    var tr = 'translate3d(' + panX.toFixed(1) + 'px, ' + panY.toFixed(1) + 'px, 0) scale(' + zoomScale.toFixed(3) + ')';
    imgEl.style.webkitTransform = tr;
    imgEl.style.transform = tr;
  }

  function resetZoomIdleTimer() {
    if (zoomIdleTimer) {
      clearTimeout(zoomIdleTimer);
      zoomIdleTimer = null;
    }
    if (isZoomed) {
      // 放大後如 60 秒無人操作，自動還原並繼續 24 小時播相
      zoomIdleTimer = setTimeout(function () {
        resetZoom(true);
      }, 60000);
    }
  }

  function enterZoomState() {
    isZoomed = true;
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    stopProgressBar();
    addClass(statusPillEl, 'paused');
    statusTextEl.innerHTML = '已放大 ' + zoomScale.toFixed(1) + 'x';
    if (zoomResetBtn) {
      zoomResetBtn.innerHTML = '已放大 ' + zoomScale.toFixed(1) + 'x・點此還原';
      addClass(zoomResetBtn, 'visible');
    }
    resetZoomIdleTimer();
  }

  function resetZoom(animate) {
    var wasZoomed = isZoomed;
    zoomScale = 1;
    panX = 0;
    panY = 0;
    isZoomed = false;
    if (zoomIdleTimer) {
      clearTimeout(zoomIdleTimer);
      zoomIdleTimer = null;
    }
    if (zoomResetBtn) {
      removeClass(zoomResetBtn, 'visible');
    }
    applyZoomTransform(animate !== false);

    if (wasZoomed) {
      if (isPaused) {
        addClass(statusPillEl, 'paused');
        statusTextEl.innerHTML = '已暫停';
        resetIdleResume();
      } else {
        removeClass(statusPillEl, 'paused');
        statusTextEl.innerHTML = '24H 循環播放';
        scheduleNextSlide();
      }
    }
  }

  // 5. 切換相片
  function showSlide(targetIndex) {
    if (isZoomed) {
      resetZoom(false);
    }
    if (!photos.length) {
      captionEl.innerHTML = '尚未加入相片';
      subtitleEl.innerHTML = '請按右上角齒輪掃描網店圖片';
      counterEl.innerHTML = '0 / 0';
      return;
    }

    var safeIndex = ((targetIndex % photos.length) + photos.length) % photos.length;
    var item = photos[safeIndex];

    var loader = new Image();
    loader.onload = function () {
      consecutiveErrors = 0;
      currentIndex = safeIndex;

      var incoming = activeLayerIsA ? slideB : slideA;
      var outgoing = activeLayerIsA ? slideA : slideB;
      activeLayerIsA = !activeLayerIsA;

      var bgUrl = 'url("' + item.src.replace(/"/g, '\\"') + '")';
      var imgDiv = incoming.querySelector('.slide-image');
      var ambDiv = incoming.querySelector('.slide-ambient');
      var photoImg = incoming.querySelector('.slide-photo');

      removeClass(imgDiv, 'zoom-anim');
      imgDiv.style.webkitTransform = 'translate3d(0, 0, 0) scale(1)';
      imgDiv.style.transform = 'translate3d(0, 0, 0) scale(1)';

      // 完整顯示模式用圓角畫框 <img>；填滿全螢幕模式用 background-image
      if (displayMode === 'cover') {
        imgDiv.style.backgroundImage = bgUrl;
      } else {
        imgDiv.style.backgroundImage = 'none';
      }
      if (photoImg) {
        photoImg.onload = function () {
          fitSinglePhoto(photoImg);
        };
        photoImg.src = item.src;
        photoImg.alt = item.caption || 'Chillveg';
        if (photoImg.complete && photoImg.naturalWidth) {
          fitSinglePhoto(photoImg);
        }
      }
      if (currentTheme === 'dark' && displayMode !== 'cover') {
        ambDiv.style.backgroundImage = bgUrl;
      } else {
        ambDiv.style.backgroundImage = 'none';
      }

      addClass(incoming, 'active');
      removeClass(outgoing, 'active');

      renderCurrentCaption();
      counterEl.innerHTML = (safeIndex + 1) + ' / ' + photos.length;

      preloadIndex(safeIndex + 1);
      scheduleNextSlide();
    };

    loader.onerror = function () {
      consecutiveErrors++;
      if (consecutiveErrors < photos.length) {
        setTimeout(function () {
          showSlide(safeIndex + 1);
        }, 800);
      } else {
        showToast('網絡暫時不穩，稍後自動重試...');
        consecutiveErrors = 0;
        setTimeout(function () {
          showSlide(safeIndex);
        }, 10000);
      }
    };

    loader.src = item.src;
  }

  function scheduleNextSlide() {
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    if (isPaused || isZoomed || isModalOpen || isCatalogOpen || isAdminOpen || isPinOpen) {
      stopProgressBar();
      return;
    }
    startProgressBar();
    slideTimer = setTimeout(function () {
      showSlide(currentIndex + 1);
    }, intervalMs);
  }

  // 6. 暫停／繼續與閒置自動恢復
  function resetIdleResume() {
    if (idleResumeTimer) {
      clearTimeout(idleResumeTimer);
      idleResumeTimer = null;
    }
    if (isPaused && !isModalOpen && !isAdminOpen && !isPinOpen) {
      idleResumeTimer = setTimeout(function () {
        setPaused(false, true);
      }, idleResumeMs);
    }
  }

  function setPaused(paused, silent) {
    isPaused = paused;
    if (isPaused) {
      addClass(statusPillEl, 'paused');
      statusTextEl.innerHTML = '已暫停';
      if (slideTimer) {
        clearTimeout(slideTimer);
        slideTimer = null;
      }
      stopProgressBar();
      resetIdleResume();
      if (!silent) {
        showToast('已暫停・' + Math.round(idleResumeMs / 1000) + ' 秒後自動繼續');
      }
    } else {
      removeClass(statusPillEl, 'paused');
      statusTextEl.innerHTML = '24H 循環播放';
      if (idleResumeTimer) {
        clearTimeout(idleResumeTimer);
        idleResumeTimer = null;
      }
      if (!silent) {
        showToast('繼續 24 小時自動播放');
      }
      scheduleNextSlide();
    }
  }

  function goManual(delta) {
    if (isModalOpen || isCatalogOpen || isAdminOpen || isPinOpen) return;
    if (isPaused) {
      resetIdleResume();
    }
    showSlide(currentIndex + delta);
  }

  // 7. 放大版 QR Code 視窗
  function openQrModal() {
    if (isAdminOpen || isPinOpen) return;
    isModalOpen = true;
    addClass(qrModal, 'open');
    qrModal.setAttribute('aria-hidden', 'false');
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    stopProgressBar();

    modalSecondsLeft = Math.max(15, Math.round(idleResumeMs / 1000) + 15);
    updateModalCountdown();
    if (modalCountdownTimer) clearInterval(modalCountdownTimer);
    modalCountdownTimer = setInterval(function () {
      modalSecondsLeft--;
      if (modalSecondsLeft <= 0) {
        closeQrModal();
      } else {
        updateModalCountdown();
      }
    }, 1000);
  }

  function updateModalCountdown() {
    modalCountdown.innerHTML = modalSecondsLeft + ' 秒後自動返回相簿';
  }

  function closeQrModal() {
    isModalOpen = false;
    removeClass(qrModal, 'open');
    qrModal.setAttribute('aria-hidden', 'true');
    if (modalCountdownTimer) {
      clearInterval(modalCountdownTimer);
      modalCountdownTimer = null;
    }
    if (!isPaused) {
      scheduleNextSlide();
    } else {
      resetIdleResume();
    }
  }

  // 7b. 全部款式格仔總目錄
  function resetCatalogIdleTimer() {
    if (catalogIdleTimer) {
      clearTimeout(catalogIdleTimer);
      catalogIdleTimer = null;
    }
    if (isCatalogOpen) {
      catalogIdleTimer = setTimeout(function () {
        closeCatalogModal();
      }, 60000);
    }
  }

  function getThumbSrc(src) {
    return String(src || '').replace('/800x.', '/375x.');
  }

  function openCatalogModal() {
    if (isAdminOpen || isPinOpen) return;
    if (isModalOpen) closeQrModal();
    if (isZoomed) resetZoom(false);
    isCatalogOpen = true;

    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    stopProgressBar();

    if (catalogSubtitle) {
      catalogSubtitle.innerHTML = '共 ' + photos.length + ' 款・點按任何一款即時放大瀏覽';
    }

    var html = [];
    var idx, item, nameHtml, priceHtml, metaHtml, curCls;
    for (idx = 0; idx < photos.length; idx++) {
      item = photos[idx];
      curCls = (idx === currentIndex) ? ' current' : '';
      nameHtml = showTitle
        ? ('<div class="catalog-name">' + escapeHtml(item.caption || ('款式 ' + (idx + 1))) + '</div>')
        : '';
      priceHtml = (showPrice && item.price)
        ? ('<div class="catalog-price">' + escapeHtml(item.price) + '</div>')
        : '';
      metaHtml = (nameHtml || priceHtml)
        ? ('<div class="catalog-meta">' + nameHtml + priceHtml + '</div>')
        : '';
      html.push(
        '<div class="catalog-col">' +
          '<div class="catalog-item' + curCls + '" data-cat-idx="' + idx + '">' +
            '<div class="catalog-thumb" style="background-image:url(\'' + getThumbSrc(item.src).replace(/'/g, "\\'") + '\')"></div>' +
            metaHtml +
          '</div>' +
        '</div>'
      );
    }
    catalogGrid.innerHTML = html.join('');
    catalogGrid.scrollTop = 0;
    addClass(catalogModal, 'open');
    catalogModal.setAttribute('aria-hidden', 'false');
    resetCatalogIdleTimer();
  }

  function closeCatalogModal(skipResume) {
    isCatalogOpen = false;
    if (catalogIdleTimer) {
      clearTimeout(catalogIdleTimer);
      catalogIdleTimer = null;
    }
    removeClass(catalogModal, 'open');
    catalogModal.setAttribute('aria-hidden', 'true');
    // 關閉後清空縮圖 DOM 釋放舊 iPad 記憶體
    catalogGrid.innerHTML = '';
    if (skipResume !== true) {
      if (!isPaused) {
        scheduleNextSlide();
      } else {
        resetIdleResume();
      }
    }
  }

  // 8. 店員密碼與價錢／圖片管理面板
  function renderPinDots() {
    var dots = pinDotsEl.querySelectorAll('.pin-dot');
    var k;
    for (k = 0; k < dots.length; k++) {
      if (k < pinBuffer.length) {
        addClass(dots[k], 'filled');
      } else {
        removeClass(dots[k], 'filled');
      }
    }
  }

  function openPinModal() {
    if (!requiredPin) {
      openAdminModal();
      return;
    }
    if (isModalOpen) closeQrModal();
    isPinOpen = true;
    pinBuffer = '';
    pinErrorEl.innerHTML = '';
    renderPinDots();
    addClass(pinModal, 'open');
    pinModal.setAttribute('aria-hidden', 'false');
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    stopProgressBar();
  }

  function closePinModal(resumeSlides) {
    isPinOpen = false;
    pinBuffer = '';
    removeClass(pinModal, 'open');
    pinModal.setAttribute('aria-hidden', 'true');
    if (resumeSlides !== false && !isAdminOpen) {
      if (!isPaused) {
        scheduleNextSlide();
      } else {
        resetIdleResume();
      }
    }
  }

  function handlePinKey(key) {
    if (!isPinOpen) return;
    pinErrorEl.innerHTML = '';
    if (key === 'clear') {
      pinBuffer = '';
      renderPinDots();
      return;
    }
    if (key === 'back') {
      pinBuffer = pinBuffer.slice(0, -1);
      renderPinDots();
      return;
    }
    if (pinBuffer.length >= requiredPin.length) return;
    pinBuffer += key;
    renderPinDots();

    if (pinBuffer.length === requiredPin.length) {
      if (pinBuffer === requiredPin) {
        closePinModal(false);
        openAdminModal();
      } else {
        pinErrorEl.innerHTML = '密碼錯誤，請重試';
        setTimeout(function () {
          pinBuffer = '';
          renderPinDots();
        }, 350);
      }
    }
  }

  function renderAdminToggleBtn() {
    if (adminTitleToggle) {
      if (draftShowTitle) {
        addClass(adminTitleToggle, 'on');
        adminTitleToggle.innerHTML = '已開啟';
      } else {
        removeClass(adminTitleToggle, 'on');
        adminTitleToggle.innerHTML = '已關閉';
      }
    }
    if (draftShowPrice) {
      addClass(adminPriceToggle, 'on');
      adminPriceToggle.innerHTML = '已開啟';
    } else {
      removeClass(adminPriceToggle, 'on');
      adminPriceToggle.innerHTML = '已關閉';
    }
  }

  function renderAdminOptionPills() {
    var tBtns = adminThemeGroup ? adminThemeGroup.querySelectorAll('.admin-pill-btn') : [];
    var k;
    for (k = 0; k < tBtns.length; k++) {
      if (tBtns[k].getAttribute('data-theme') === draftTheme) {
        addClass(tBtns[k], 'active');
      } else {
        removeClass(tBtns[k], 'active');
      }
    }
    var sBtns = adminSpeedGroup.querySelectorAll('.admin-pill-btn');
    for (k = 0; k < sBtns.length; k++) {
      if (Number(sBtns[k].getAttribute('data-sec')) === draftIntervalSec) {
        addClass(sBtns[k], 'active');
      } else {
        removeClass(sBtns[k], 'active');
      }
    }
    var mBtns = adminModeGroup.querySelectorAll('.admin-pill-btn');
    for (k = 0; k < mBtns.length; k++) {
      if (mBtns[k].getAttribute('data-mode') === draftDisplayMode) {
        addClass(mBtns[k], 'active');
      } else {
        removeClass(mBtns[k], 'active');
      }
    }
  }

  function syncInputsToDraft() {
    var inputs = adminPhotoList.querySelectorAll('.admin-price-input');
    var j, idx, val;
    for (j = 0; j < inputs.length; j++) {
      idx = Number(inputs[j].getAttribute('data-idx'));
      val = (inputs[j].value || '').replace(/^\s+|\s+$/g, '');
      if (draftPhotos[idx]) {
        draftPhotos[idx].price = val;
      }
    }
  }

  function buildAdminList() {
    var html = [];
    var idx, item;
    if (!draftPhotos.length) {
      adminPhotoList.innerHTML = '<div style="padding:18px;text-align:center;color:#718074;font-size:14px;">目前沒有相片，請按上方「一鍵自動掃描網店圖片」或「重設預設值」</div>';
      return;
    }
    for (idx = 0; idx < draftPhotos.length; idx++) {
      item = draftPhotos[idx];
      html.push(
        '<div class="admin-item">' +
          '<div class="admin-thumb" style="background-image:url(\'' + getThumbSrc(item.src).replace(/'/g, "\\'") + '\')"></div>' +
          '<div class="admin-item-name">' + escapeHtml(item.caption || ('相片 ' + (idx + 1))) + '</div>' +
          '<button type="button" class="admin-del-btn" data-del-idx="' + idx + '">刪除</button>' +
          '<input type="text" class="admin-price-input" data-idx="' + idx + '" value="' + escapeHtml(item.price || '') + '" placeholder="例如 HK$688.00">' +
        '</div>'
      );
    }
    adminPhotoList.innerHTML = html.join('');
  }

  function scanWebsiteCatalog() {
    syncInputsToDraft();
    adminScanBtn.disabled = true;
    adminScanBtn.innerHTML = '掃描中...';
    adminScanStatus.innerHTML = '正在讀取 chillveg.store 最新產品圖片...';

    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'catalog.json?t=' + (new Date()).getTime(), true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      adminScanBtn.disabled = false;
      adminScanBtn.innerHTML = '一鍵自動掃描網店圖片';

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          var data = JSON.parse(xhr.responseText);
          var scanned = (data && data.photos) ? data.photos : [];
          if (!scanned.length) {
            adminScanStatus.innerHTML = '暫時未搵到網店產品相片';
            return;
          }

          // 建立現有款式索引，避免重複加入，同時補入新款式
          var existingMap = {};
          var k;
          for (k = 0; k < draftPhotos.length; k++) {
            var keyName = (draftPhotos[k].caption || draftPhotos[k].src).toUpperCase();
            existingMap[keyName] = true;
          }

          var addedCount = 0;
          for (k = 0; k < scanned.length; k++) {
            var sItem = scanned[k];
            var sKey = (sItem.caption || sItem.src).toUpperCase();
            if (!existingMap[sKey]) {
              draftPhotos.push({
                src: sItem.src,
                caption: sItem.caption || '',
                price: sItem.price || '',
                subtitle: sItem.subtitle || 'Chillveg 精選款式'
              });
              existingMap[sKey] = true;
              if (draftDeletedKeys[sKey]) {
                delete draftDeletedKeys[sKey];
              }
              addedCount++;
            }
          }

          buildAdminList();
          var updatedInfo = data.updatedAt ? ('（更新時間：' + data.updatedAt + '）') : '';
          if (addedCount > 0) {
            adminScanStatus.innerHTML = '成功新增 ' + addedCount + ' 張網店圖片！共 ' + draftPhotos.length + ' 張，記得按「儲存」' + updatedInfo;
          } else {
            adminScanStatus.innerHTML = '已經包含晒網店最新 ' + draftPhotos.length + ' 張圖片！' + updatedInfo;
          }
        } catch (e) {
          adminScanStatus.innerHTML = '讀取網店資料失敗，請稍後重試';
        }
      } else {
        adminScanStatus.innerHTML = '無法連線掃描，請檢查 Wi-Fi';
      }
    };
    xhr.send();
  }

  function cloneMap(obj) {
    var copy = {};
    var k;
    for (k in obj) {
      if (Object.prototype.hasOwnProperty.call(obj, k)) {
        copy[k] = obj[k];
      }
    }
    return copy;
  }

  // 開機及每 4 小時自動重整後，靜默檢查 catalog.json 並自動加入網店新上架產品（不恢復已刪除相片）
  function autoSyncCatalogOnBoot() {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', 'catalog.json?t=' + (new Date()).getTime(), true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || xhr.status < 200 || xhr.status >= 300) return;
      try {
        var data = JSON.parse(xhr.responseText);
        var scanned = (data && data.photos) ? data.photos : [];
        if (!scanned.length) return;

        var existingMap = {};
        var k;
        for (k = 0; k < photos.length; k++) {
          existingMap[getPhotoKey(photos[k])] = true;
        }

        var addedCount = 0;
        for (k = 0; k < scanned.length; k++) {
          var sItem = scanned[k];
          var sKey = getPhotoKey(sItem);
          if (!sKey || existingMap[sKey] || deletedKeys[sKey]) continue;
          photos.push({
            src: sItem.src,
            caption: sItem.caption || '',
            price: sItem.price || '',
            subtitle: sItem.subtitle || 'Chillveg 精選款式'
          });
          existingMap[sKey] = true;
          addedCount++;
        }

        if (addedCount > 0) {
          saveLocalOverrides();
          if (btnCatalogCount) {
            btnCatalogCount.innerHTML = '共 ' + photos.length + ' 款';
          }
          if (currentIndex >= 0 && counterEl) {
            counterEl.innerHTML = (currentIndex + 1) + ' / ' + photos.length;
          }
        }
      } catch (e) {}
    };
    xhr.send();
  }

  function openAdminModal() {
    if (isModalOpen) closeQrModal();
    isAdminOpen = true;
    draftShowTitle = showTitle;
    draftShowPrice = showPrice;
    draftIntervalSec = slideIntervalSec;
    draftDisplayMode = displayMode;
    draftTheme = currentTheme;
    draftPhotos = clonePhotos(photos);
    draftDeletedKeys = cloneMap(deletedKeys);
    renderAdminToggleBtn();
    renderAdminOptionPills();
    adminScanStatus.innerHTML = '目前共 ' + draftPhotos.length + ' 張相片・可掃描網店最新產品';
    buildAdminList();
    addClass(adminModal, 'open');
    adminModal.setAttribute('aria-hidden', 'false');
    if (slideTimer) {
      clearTimeout(slideTimer);
      slideTimer = null;
    }
    stopProgressBar();
  }

  function closeAdminModal() {
    isAdminOpen = false;
    applyTheme(currentTheme);
    removeClass(adminModal, 'open');
    adminModal.setAttribute('aria-hidden', 'true');
    if (!isPaused) {
      scheduleNextSlide();
    } else {
      resetIdleResume();
    }
  }

  function saveAdminChanges() {
    syncInputsToDraft();
    if (!draftPhotos.length) {
      showToast('請至少保留 1 張相片！');
      return;
    }
    showTitle = draftShowTitle;
    showPrice = draftShowPrice;
    slideIntervalSec = draftIntervalSec;
    intervalMs = slideIntervalSec * 1000;
    displayMode = draftDisplayMode;
    currentTheme = draftTheme;
    applyDisplayMode();
    applyTheme(currentTheme);
    photos = clonePhotos(draftPhotos);
    deletedKeys = cloneMap(draftDeletedKeys);
    if (btnCatalogCount) {
      btnCatalogCount.innerHTML = '共 ' + photos.length + ' 款';
    }
    saveLocalOverrides();
    closeAdminModal();
    showSlide(0);
    showToast('已儲存設定（' + slideIntervalSec + ' 秒／張・共 ' + photos.length + ' 張）');
  }

  function resetAdminChanges() {
    clearLocalOverrides();
    intervalMs = slideIntervalSec * 1000;
    applyDisplayMode();
    applyTheme(currentTheme);
    draftShowTitle = showTitle;
    draftShowPrice = showPrice;
    draftIntervalSec = slideIntervalSec;
    draftDisplayMode = displayMode;
    draftTheme = currentTheme;
    draftPhotos = clonePhotos(photos);
    draftDeletedKeys = {};
    renderAdminToggleBtn();
    renderAdminOptionPills();
    adminScanStatus.innerHTML = '已還原預設 ' + draftPhotos.length + ' 張相片';
    buildAdminList();
    showSlide(0);
    showToast('已重設回預設相片與價錢');
  }

  // 9. 綁定事件
  function bindEvents() {
    if (btnSettings) {
      btnSettings.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        openPinModal();
      }, false);
    }

    if (pinKeypadEl) {
      pinKeypadEl.addEventListener('click', function (e) {
        var target = e.target || e.srcElement;
        var key = target && target.getAttribute ? target.getAttribute('data-key') : null;
        if (key) {
          handlePinKey(key);
        }
      }, false);
    }
    if (pinCancelBtn) {
      pinCancelBtn.addEventListener('click', function () {
        closePinModal(true);
      }, false);
    }
    if (pinBackdrop) {
      pinBackdrop.addEventListener('click', function () {
        closePinModal(true);
      }, false);
    }

    if (brandBoxEl) {
      brandBoxEl.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        brandTapCount++;
        if (brandTapTimer) clearTimeout(brandTapTimer);
        if (brandTapCount >= 5) {
          brandTapCount = 0;
          openPinModal();
        } else {
          brandTapTimer = setTimeout(function () {
            brandTapCount = 0;
          }, 2500);
        }
      }, false);
    }

    if (adminTitleToggle) {
      adminTitleToggle.addEventListener('click', function () {
        draftShowTitle = !draftShowTitle;
        renderAdminToggleBtn();
      }, false);
    }

    adminPriceToggle.addEventListener('click', function () {
      draftShowPrice = !draftShowPrice;
      renderAdminToggleBtn();
    }, false);

    if (adminThemeGroup) {
      adminThemeGroup.addEventListener('click', function (e) {
        var target = e.target || e.srcElement;
        while (target && target !== adminThemeGroup && (!target.getAttribute || !target.getAttribute('data-theme'))) {
          target = target.parentNode;
        }
        var th = target && target.getAttribute ? target.getAttribute('data-theme') : null;
        if (th && isValidTheme(th)) {
          draftTheme = th;
          renderAdminOptionPills();
          applyTheme(draftTheme);
        }
      }, false);
    }

    if (adminSpeedGroup) {
      adminSpeedGroup.addEventListener('click', function (e) {
        var target = e.target || e.srcElement;
        var sec = target && target.getAttribute ? target.getAttribute('data-sec') : null;
        if (sec) {
          draftIntervalSec = Number(sec);
          renderAdminOptionPills();
        }
      }, false);
    }

    if (adminModeGroup) {
      adminModeGroup.addEventListener('click', function (e) {
        var target = e.target || e.srcElement;
        var mode = target && target.getAttribute ? target.getAttribute('data-mode') : null;
        if (mode) {
          draftDisplayMode = mode;
          renderAdminOptionPills();
        }
      }, false);
    }

    if (adminScanBtn) {
      adminScanBtn.addEventListener('click', scanWebsiteCatalog, false);
    }

    // 單張圖片刪除按鈕（事件委派）
    adminPhotoList.addEventListener('click', function (e) {
      var target = e.target || e.srcElement;
      if (target && target.getAttribute && target.getAttribute('data-del-idx') !== null) {
        syncInputsToDraft();
        var delIdx = Number(target.getAttribute('data-del-idx'));
        if (delIdx >= 0 && delIdx < draftPhotos.length) {
          var removedKey = getPhotoKey(draftPhotos[delIdx]);
          if (removedKey) {
            draftDeletedKeys[removedKey] = true;
          }
          draftPhotos.splice(delIdx, 1);
          buildAdminList();
          adminScanStatus.innerHTML = '已移除 1 張，剩餘 ' + draftPhotos.length + ' 張（按「儲存」生效）';
        }
      }
    }, false);

    adminSaveBtn.addEventListener('click', saveAdminChanges, false);
    adminResetBtn.addEventListener('click', resetAdminChanges, false);
    adminCancelBtn.addEventListener('click', closeAdminModal, false);
    adminCloseX.addEventListener('click', closeAdminModal, false);
    adminBackdrop.addEventListener('click', closeAdminModal, false);

    zonePrev.addEventListener('click', function () {
      if (isZoomed) return;
      goManual(-1);
    }, false);

    zoneNext.addEventListener('click', function () {
      if (isZoomed) return;
      goManual(1);
    }, false);

    zoneToggle.addEventListener('click', function () {
      if (isZoomed) return;
      setPaused(!isPaused, false);
    }, false);

    if (zoomResetBtn) {
      zoomResetBtn.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        resetZoom(true);
      }, false);
    }

    btnPrev.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      goManual(-1);
    }, false);

    btnNext.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      goManual(1);
    }, false);

    if (btnCatalog) {
      btnCatalog.addEventListener('click', function () {
        openCatalogModal();
      }, false);
    }
    if (catalogCloseBtn) {
      catalogCloseBtn.addEventListener('click', function () {
        closeCatalogModal(false);
      }, false);
    }
    if (catalogBackdrop) {
      catalogBackdrop.addEventListener('click', function () {
        closeCatalogModal(false);
      }, false);
    }
    if (catalogGrid) {
      catalogGrid.addEventListener('scroll', resetCatalogIdleTimer, false);
      catalogGrid.addEventListener('click', function (e) {
        var target = e.target || e.srcElement;
        while (target && target !== catalogGrid && (!target.getAttribute || target.getAttribute('data-cat-idx') === null)) {
          target = target.parentNode;
        }
        if (target && target.getAttribute && target.getAttribute('data-cat-idx') !== null) {
          var chosenIdx = Number(target.getAttribute('data-cat-idx'));
          closeCatalogModal(true);
          showSlide(chosenIdx);
        }
      }, false);
    }

    qrCardBtn.addEventListener('click', function () {
      openQrModal();
    }, false);

    qrModalBackdrop.addEventListener('click', function () {
      closeQrModal();
    }, false);

    modalCloseBtn.addEventListener('click', function () {
      closeQrModal();
    }, false);

    var touchStartX = 0;
    var touchStartY = 0;
    var touchMoved = false;
    var isPinching = false;
    var pinchStartDist = 0;
    var pinchStartScale = 1;
    var panStartX = 0;
    var panStartY = 0;

    function getTouchDist(t1, t2) {
      var dx = t1.clientX - t2.clientX;
      var dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    }

    window.addEventListener('resize', updateFrameBounds, false);
    window.addEventListener('orientationchange', function () {
      setTimeout(updateFrameBounds, 200);
    }, false);

    // 防止 iOS Safari 放大整個網頁介面，只放大相片本身
    touchLayer.addEventListener('gesturestart', function (e) {
      if (e && e.preventDefault) e.preventDefault();
    }, false);
    touchLayer.addEventListener('gesturechange', function (e) {
      if (e && e.preventDefault) e.preventDefault();
    }, false);

    touchLayer.addEventListener('touchstart', function (e) {
      if (!e.touches) return;
      if (e.touches.length === 2) {
        if (e.preventDefault) e.preventDefault();
        isPinching = true;
        touchMoved = true;
        pinchStartDist = getTouchDist(e.touches[0], e.touches[1]) || 1;
        pinchStartScale = zoomScale;
        resetZoomIdleTimer();
      } else if (e.touches.length === 1) {
        isPinching = false;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        panStartX = panX;
        panStartY = panY;
        touchMoved = false;
        if (isZoomed) {
          resetZoomIdleTimer();
        }
      }
    }, false);

    touchLayer.addEventListener('touchmove', function (e) {
      if (!e.touches) return;
      if (e.touches.length === 2) {
        if (e.preventDefault) e.preventDefault();
        isPinching = true;
        touchMoved = true;
        var dist = getTouchDist(e.touches[0], e.touches[1]);
        var nextScale = pinchStartScale * (dist / pinchStartDist);
        if (nextScale < 1) nextScale = 1;
        if (nextScale > 4) nextScale = 4;
        zoomScale = nextScale;
        if (zoomScale > 1.05) {
          clampPan();
          applyZoomTransform(false);
          enterZoomState();
        } else {
          zoomScale = 1;
          panX = 0;
          panY = 0;
          applyZoomTransform(false);
        }
      } else if (e.touches.length === 1 && !isPinching) {
        var dx = e.touches[0].clientX - touchStartX;
        var dy = e.touches[0].clientY - touchStartY;
        if (isZoomed) {
          if (e.preventDefault) e.preventDefault();
          touchMoved = true;
          panX = panStartX + dx;
          panY = panStartY + dy;
          clampPan();
          applyZoomTransform(false);
          resetZoomIdleTimer();
        } else if (Math.abs(dx) > 20) {
          touchMoved = true;
        }
      }
    }, false);

    touchLayer.addEventListener('touchend', function (e) {
      if (isPinching) {
        if (!e.touches || e.touches.length < 2) {
          isPinching = false;
          if (zoomScale <= 1.08) {
            resetZoom(true);
          } else {
            enterZoomState();
          }
        }
        return;
      }
      if (isZoomed) {
        resetZoomIdleTimer();
        return;
      }
      if (!touchMoved || !e.changedTouches || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - touchStartX;
      var dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          goManual(1);
        } else {
          goManual(-1);
        }
      }
    }, false);

    document.addEventListener('keydown', function (e) {
      if (isPinOpen) {
        if ((e.keyCode || e.which) === 27) closePinModal(true);
        return;
      }
      if (isAdminOpen) {
        if ((e.keyCode || e.which) === 27) closeAdminModal();
        return;
      }
      var code = e.keyCode || e.which;
      if (code === 37) goManual(-1);
      else if (code === 39) goManual(1);
      else if (code === 32) setPaused(!isPaused, false);
      else if (code === 27 && isModalOpen) closeQrModal();
    }, false);
  }

  // 10. 24 小時長跑自動重新整理
  function setupAutoReload() {
    if (autoReloadMs > 0) {
      setTimeout(function () {
        if (!isModalOpen && !isCatalogOpen && !isAdminOpen && !isPinOpen && !isZoomed) {
          window.location.reload(true);
        } else {
          setTimeout(function () {
            if (!isCatalogOpen && !isAdminOpen && !isPinOpen && !isZoomed) {
              window.location.reload(true);
            }
          }, 120000);
        }
      }, autoReloadMs);
    }
  }

  // 啟動
  function init() {
    loadLocalOverrides();
    applyConfigUI();
    updateClock();
    setInterval(updateClock, 15000);
    bindEvents();
    setupAutoReload();
    showSlide(0);
    // 背景自動同步最新網店上架產品（尊重已刪除紀錄）
    setTimeout(autoSyncCatalogOnBoot, 1200);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, false);
  }
})();
