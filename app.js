/**
 * ============================================================
 * Chillveg 24 小時智能相簿引擎 (嚴格 ES5，專為舊 iPad 優化)
 * 支援：雙層緩衝、離線 QR Code、店員價錢管理面板（連按左上角標誌 5 下）
 * ============================================================
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'chillveg_kiosk_overrides_v1';
  var cfg = window.KIOSK_CONFIG || {};
  var rawPhotos = cfg.photos || [];

  // 正規化相片清單：同時支援 'photos/01.jpg' 或 { src, caption, price, subtitle }
  var photos = [];
  var i;
  for (i = 0; i < rawPhotos.length; i++) {
    if (typeof rawPhotos[i] === 'string') {
      photos.push({ src: rawPhotos[i], caption: '', price: '', subtitle: '' });
    } else if (rawPhotos[i] && rawPhotos[i].src) {
      photos.push({
        src: rawPhotos[i].src,
        caption: rawPhotos[i].caption || '',
        price: rawPhotos[i].price || '',
        subtitle: rawPhotos[i].subtitle || ''
      });
    }
  }

  // 本機儲存覆寫（顯示價錢開關＋每張相自訂價錢）
  var showPrice = (cfg.showPrice !== false);
  var priceOverrides = {};

  function loadLocalOverrides() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.showPrice === 'boolean') {
        showPrice = parsed.showPrice;
      }
      if (parsed && parsed.prices && typeof parsed.prices === 'object') {
        priceOverrides = parsed.prices;
      }
    } catch (e) {}
  }

  function saveLocalOverrides() {
    try {
      var payload = {
        showPrice: showPrice,
        prices: priceOverrides
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clearLocalOverrides() {
    showPrice = (cfg.showPrice !== false);
    priceOverrides = {};
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (e) {}
  }

  function getEffectivePrice(item) {
    if (!item) return '';
    if (Object.prototype.hasOwnProperty.call(priceOverrides, item.src)) {
      return priceOverrides[item.src];
    }
    return item.price || '';
  }

  var intervalMs = Math.max(2, Number(cfg.slideIntervalSeconds) || 6) * 1000;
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
  var captionWrapEl = document.getElementById('caption-wrap');
  var captionEl = document.getElementById('slide-caption');
  var subtitleEl = document.getElementById('slide-subtitle');
  var counterEl = document.getElementById('slide-counter');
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
  var adminPriceToggle = document.getElementById('admin-price-toggle');
  var adminPhotoList = document.getElementById('admin-photo-list');
  var adminSaveBtn = document.getElementById('admin-save-btn');
  var adminResetBtn = document.getElementById('admin-reset-btn');
  var adminCancelBtn = document.getElementById('admin-cancel-btn');

  // 狀態變數
  var currentIndex = -1;
  var activeLayerIsA = true;
  var isPaused = false;
  var isModalOpen = false;
  var isPinOpen = false;
  var isAdminOpen = false;
  var pinBuffer = '';
  var requiredPin = String(cfg.adminPin || '2828');
  var draftShowPrice = true;
  var slideTimer = null;
  var idleResumeTimer = null;
  var modalCountdownTimer = null;
  var modalSecondsLeft = 0;
  var toastTimer = null;
  var consecutiveErrors = 0;
  var progressStartTime = 0;
  var progressRafTimer = null;

  // 連按 5 下觸發店員管理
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

  // 更新目前畫面嘅標題與價錢文字
  function renderCurrentCaption() {
    if (cfg.showCaption === false || currentIndex < 0 || !photos[currentIndex]) return;
    var item = photos[currentIndex];
    var effPrice = getEffectivePrice(item);
    var subText = item.subtitle || '';

    captionEl.innerHTML = escapeHtml(item.caption || '');
    if (showPrice && effPrice) {
      subtitleEl.innerHTML = escapeHtml(subText ? (subText + '・' + effPrice) : effPrice);
    } else {
      subtitleEl.innerHTML = escapeHtml(subText);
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

    if (cfg.displayMode === 'cover') {
      addClass(appEl, 'mode-cover');
    }

    // 轉場時間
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

    // 網店按鈕
    btnWebsite.href = websiteUrl;
    btnWebsiteLabel.innerHTML = escapeHtml(websiteBtnText);
    btnWebsiteUrl.innerHTML = escapeHtml(websiteDisplay);
    if (cfg.showWebsiteButton === false) {
      addClass(btnWebsite, 'hidden');
    }

    // QR Code 卡片與彈窗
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
        window.SimpleQR.render(qrMiniWrap, websiteUrl, 148);
        window.SimpleQR.render(qrLargeWrap, websiteUrl, 220);
      } catch (e) {
        addClass(qrCardBtn, 'hidden');
      }
    }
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
    progressFill.style.width = '0%';
    progressRafTimer = setInterval(function () {
      if (isPaused || isModalOpen || isAdminOpen || isPinOpen) return;
      var elapsed = (new Date()).getTime() - progressStartTime;
      var pct = Math.min(100, (elapsed / intervalMs) * 100);
      progressFill.style.width = pct.toFixed(1) + '%';
    }, 120);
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

  // 5. 切換相片
  function showSlide(targetIndex) {
    if (!photos.length) {
      captionEl.innerHTML = '尚未加入相片';
      subtitleEl.innerHTML = '請於 config.js 加入相片路徑';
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

      imgDiv.style.backgroundImage = bgUrl;
      ambDiv.style.backgroundImage = bgUrl;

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
    if (isPaused || isModalOpen || isAdminOpen || isPinOpen) {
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
    if (isPaused && !isModalOpen && !isAdminOpen) {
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
    if (isModalOpen || isAdminOpen || isPinOpen) return;
    if (isPaused) {
      resetIdleResume();
    }
    showSlide(currentIndex + delta);
  }

  // 7. 放大版 QR Code 視窗
  function openQrModal() {
    if (isAdminOpen) return;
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

  // 8. 店員密碼與價錢管理面板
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
    if (draftShowPrice) {
      addClass(adminPriceToggle, 'on');
      adminPriceToggle.innerHTML = '已開啟';
    } else {
      removeClass(adminPriceToggle, 'on');
      adminPriceToggle.innerHTML = '已關閉';
    }
  }

  function buildAdminList() {
    var html = [];
    var idx, item, effPrice;
    for (idx = 0; idx < photos.length; idx++) {
      item = photos[idx];
      effPrice = getEffectivePrice(item);
      html.push(
        '<div class="admin-item">' +
          '<div class="admin-thumb" style="background-image:url(\'' + item.src.replace(/'/g, "\\'") + '\')"></div>' +
          '<div class="admin-item-name">' + escapeHtml(item.caption || ('相片 ' + (idx + 1))) + '</div>' +
          '<input type="text" class="admin-price-input" data-idx="' + idx + '" value="' + escapeHtml(effPrice) + '" placeholder="例如 HK$688.00">' +
        '</div>'
      );
    }
    adminPhotoList.innerHTML = html.join('');
  }

  function openAdminModal() {
    if (isModalOpen) closeQrModal();
    isAdminOpen = true;
    draftShowPrice = showPrice;
    renderAdminToggleBtn();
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
    removeClass(adminModal, 'open');
    adminModal.setAttribute('aria-hidden', 'true');
    if (!isPaused) {
      scheduleNextSlide();
    } else {
      resetIdleResume();
    }
  }

  function saveAdminChanges() {
    showPrice = draftShowPrice;
    var inputs = adminPhotoList.querySelectorAll('.admin-price-input');
    var j, idx, val;
    for (j = 0; j < inputs.length; j++) {
      idx = Number(inputs[j].getAttribute('data-idx'));
      val = (inputs[j].value || '').replace(/^\s+|\s+$/g, '');
      if (photos[idx]) {
        priceOverrides[photos[idx].src] = val;
      }
    }
    saveLocalOverrides();
    renderCurrentCaption();
    closeAdminModal();
    showToast(showPrice ? '已儲存價錢設定' : '已儲存設定（隱藏價錢）');
  }

  function resetAdminChanges() {
    clearLocalOverrides();
    draftShowPrice = showPrice;
    renderAdminToggleBtn();
    buildAdminList();
    renderCurrentCaption();
    showToast('已重設回網站預設價錢');
  }

  // 9. 綁定事件
  function bindEvents() {
    // 右上角半透明齒輪設定按鈕（需先輸入密碼）
    if (btnSettings) {
      btnSettings.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        openPinModal();
      }, false);
    }

    // 密碼鍵盤事件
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

    // 保留連按左上角 Chillveg 標誌 5 下作為後備開啟方式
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

    adminPriceToggle.addEventListener('click', function () {
      draftShowPrice = !draftShowPrice;
      renderAdminToggleBtn();
    }, false);

    adminSaveBtn.addEventListener('click', saveAdminChanges, false);
    adminResetBtn.addEventListener('click', resetAdminChanges, false);
    adminCancelBtn.addEventListener('click', closeAdminModal, false);
    adminCloseX.addEventListener('click', closeAdminModal, false);
    adminBackdrop.addEventListener('click', closeAdminModal, false);

    zonePrev.addEventListener('click', function () {
      goManual(-1);
    }, false);

    zoneNext.addEventListener('click', function () {
      goManual(1);
    }, false);

    zoneToggle.addEventListener('click', function () {
      setPaused(!isPaused, false);
    }, false);

    btnPrev.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      goManual(-1);
    }, false);

    btnNext.addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      goManual(1);
    }, false);

    qrCardBtn.addEventListener('click', function () {
      openQrModal();
    }, false);

    qrModalBackdrop.addEventListener('click', function () {
      closeQrModal();
    }, false);

    modalCloseBtn.addEventListener('click', function () {
      closeQrModal();
    }, false);

    // 手指左右掃動切換相片
    var touchStartX = 0;
    var touchStartY = 0;
    var touchMoved = false;

    touchLayer.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchMoved = false;
    }, false);

    touchLayer.addEventListener('touchmove', function (e) {
      if (!e.touches || e.touches.length !== 1) return;
      var dx = e.touches[0].clientX - touchStartX;
      if (Math.abs(dx) > 20) {
        touchMoved = true;
      }
    }, false);

    touchLayer.addEventListener('touchend', function (e) {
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
        if (!isModalOpen && !isAdminOpen) {
          window.location.reload(true);
        } else {
          setTimeout(function () {
            if (!isAdminOpen) {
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
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, false);
  }
})();
