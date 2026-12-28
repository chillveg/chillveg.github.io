/**
 * ============================================================
 * Chillveg 24 小時智能相簿引擎 (嚴格 ES5，專為舊 iPad 優化)
 * ============================================================
 */
(function () {
  'use strict';

  var cfg = window.KIOSK_CONFIG || {};
  var rawPhotos = cfg.photos || [];

  // 正規化相片清單：同時支援 'photos/01.jpg' 或 { src, caption, subtitle }
  var photos = [];
  var i;
  for (i = 0; i < rawPhotos.length; i++) {
    if (typeof rawPhotos[i] === 'string') {
      photos.push({ src: rawPhotos[i], caption: '', subtitle: '' });
    } else if (rawPhotos[i] && rawPhotos[i].src) {
      photos.push({
        src: rawPhotos[i].src,
        caption: rawPhotos[i].caption || '',
        subtitle: rawPhotos[i].subtitle || ''
      });
    }
  }

  var intervalMs = Math.max(2, Number(cfg.slideIntervalSeconds) || 6) * 1000;
  var transitionMs = Math.max(200, Number(cfg.transitionMs) || 900);
  var idleResumeMs = Math.max(10, Number(cfg.idleResumeSeconds) || 30) * 1000;
  var autoReloadMs = (Number(cfg.autoReloadHours) || 0) * 3600 * 1000;

  // DOM 參照
  var appEl = document.getElementById('app');
  var slideA = document.getElementById('slide-a');
  var slideB = document.getElementById('slide-b');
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

  // 狀態變數
  var currentIndex = -1;
  var activeLayerIsA = true;
  var isPaused = false;
  var isModalOpen = false;
  var slideTimer = null;
  var idleResumeTimer = null;
  var modalCountdownTimer = null;
  var modalSecondsLeft = 0;
  var toastTimer = null;
  var consecutiveErrors = 0;
  var progressStartTime = 0;
  var progressRafTimer = null;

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

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.innerHTML = msg;
    addClass(toastEl, 'visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      removeClass(toastEl, 'visible');
    }, 2200);
  }

  // 1. 套用設定到介面
  function applyConfigUI() {
    var shopName = cfg.shopName || 'Chillveg';
    var shopTagline = cfg.shopTagline || '';
    var websiteUrl = cfg.websiteUrl || 'https://www.chillveg.store';
    var websiteDisplay = cfg.websiteDisplayText || websiteUrl.replace(/^https?:\/\//, '');
    var websiteBtnText = cfg.websiteButtonText || '瀏覽網店';

    document.title = shopName + ' 智能相簿';
    brandNameEl.innerHTML = shopName;
    brandTaglineEl.innerHTML = shopTagline;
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
    btnWebsiteLabel.innerHTML = websiteBtnText;
    btnWebsiteUrl.innerHTML = websiteDisplay;
    if (cfg.showWebsiteButton === false) {
      addClass(btnWebsite, 'hidden');
    }

    // QR Code 卡片與彈窗
    modalShopName.innerHTML = shopName;
    modalShopTagline.innerHTML = shopTagline;
    modalUrlText.innerHTML = websiteUrl;
    modalOpenSite.href = websiteUrl;

    var contactLines = [];
    if (cfg.whatsapp) contactLines.push('WhatsApp：' + cfg.whatsapp);
    if (cfg.instagram) contactLines.push('Instagram：' + cfg.instagram);
    if (cfg.address) contactLines.push('門市地址：' + cfg.address);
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

  // 3. 進度條動畫（用低頻定時器減少舊 iPad CPU 負擔）
  function startProgressBar() {
    stopProgressBar();
    progressStartTime = (new Date()).getTime();
    progressFill.style.width = '0%';
    progressRafTimer = setInterval(function () {
      if (isPaused || isModalOpen) return;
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

  // 5. 切換相片（雙層緩衝＋錯誤跳過保護）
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

      // 更新文字與頁數
      if (cfg.showCaption !== false) {
        captionEl.innerHTML = item.caption || '';
        subtitleEl.innerHTML = item.subtitle || '';
      }
      counterEl.innerHTML = (safeIndex + 1) + ' / ' + photos.length;

      // 預載下一張
      preloadIndex(safeIndex + 1);

      // 排程下一張
      scheduleNextSlide();
    };

    loader.onerror = function () {
      consecutiveErrors++;
      if (consecutiveErrors < photos.length) {
        // 單張載入失敗（例如暫時斷網或檔名錯），跳去下一張避免卡死
        setTimeout(function () {
          showSlide(safeIndex + 1);
        }, 800);
      } else {
        // 全部都載唔到（例如 Wi-Fi 斷咗），10 秒後自動重試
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
    if (isPaused || isModalOpen) {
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
    if (isPaused && !isModalOpen) {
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
    if (isModalOpen) return;
    if (isPaused) {
      resetIdleResume();
    }
    showSlide(currentIndex + delta);
  }

  // 7. 放大版 QR Code 視窗
  function openQrModal() {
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

  // 8. 綁定觸控、滑動與按鈕事件
  function bindEvents() {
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

    // 鍵盤左右掣（方便喺電腦預覽時測試）
    document.addEventListener('keydown', function (e) {
      var code = e.keyCode || e.which;
      if (code === 37) goManual(-1);
      else if (code === 39) goManual(1);
      else if (code === 32) setPaused(!isPaused, false);
      else if (code === 27 && isModalOpen) closeQrModal();
    }, false);
  }

  // 9. 24 小時長跑自動重新整理（防舊 Safari 記憶體累積＋自動抓新相）
  function setupAutoReload() {
    if (autoReloadMs > 0) {
      setTimeout(function () {
        if (!isModalOpen) {
          window.location.reload(true);
        } else {
          // 如果咁啱客人開緊 QR Code，遲 2 分鐘再 reload
          setTimeout(function () {
            window.location.reload(true);
          }, 120000);
        }
      }, autoReloadMs);
    }
  }

  // 啟動
  function init() {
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
