// ==UserScript==
// @name         YYZB LiveRoom - Video Full Window No Chat Keep Controls
// @namespace    https://tampermonkey.net/
// @version      1.3
// @description  Hide chat box, make video use full window, keep DPlayer controls
// @author       You
// @include      *://7zb*.com/room/*
// @include      *://yyzb*.live/room/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const STYLE_ID = 'tm-video-full-window-keep-controls';

  const TOGGLE_ID = 'tm-video-full-window-toggle';
  const STORAGE_KEY = 'yyzbWideMode';
  let wideMode = GM_getValue(STORAGE_KEY, true);
  let activePlayer = null;
  let activeVideo = null;
  let controlTimer = null;
  let controlPlayer = null;
  let controlBottom = null;
  let addedShowController = false;

  function addStyleOnce() {
      if (document.getElementById(STYLE_ID)) return;

      const css = `
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      overflow: hidden !important;
      background: #000 !important;
    }

    /* 只隱藏頁面雜項，唔郁 DPlayer 內部 controls */
    .header-wrapper,
    footer,
    .footer,
    .chat,
    .chat-wrapper,
    .private-chat,
    .live-list,
    .recommend,
    .room-recommend,
    .gift,
    .gift-box {
      display: none !important;
    }

    /* 放大直播主區 */
    .liveRoom-wrapper,
    .live-room,
    .live-room-box,
    .live-room-box.inner,
    .media,
    .center-block,
    .video-player {
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: none !important;
      min-width: 0 !important;
      max-height: none !important;
      min-height: 0 !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      background: #000 !important;
      z-index: 999990 !important;
    }

    /* DPlayer 本體 */
    #dplayer {
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #000 !important;
      z-index: 999991 !important;
      overflow: hidden !important;
    }

    /* Video layer 放底啲 */
    #dplayer .dplayer-video-wrap,
    #dplayerVideo,
    #dplayer video,
    video[name="videoElement"],
    video.centeredVideo {
      position: relative !important;
      z-index: 1 !important;
      width: 100% !important;
      height: 100% !important;
      object-fit: contain !important;
      background: #000 !important;
    }

    /* 關鍵：保留 onscreen controls，放到最上層 */
    #dplayer .dplayer-controller-mask {
      display: block !important;
      position: absolute !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      z-index: 999998 !important;
      pointer-events: none !important;
    }

    #dplayer .dplayer-controller {
      display: block !important;
      position: absolute !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      z-index: 999999 !important;
      pointer-events: auto !important;
    }

    #dplayer .dplayer-icons,
    #dplayer .dplayer-icon,
    #dplayer .dplayer-full,
    #dplayer .dplayer-setting,
    #dplayer .dplayer-quality,
    #dplayer .dplayer-volume {
      visibility: visible !important;
      pointer-events: auto !important;
    }

    /* 中間播放/暫停提示都保留 */
    #dplayer .dplayer-bezel,
    #dplayer .dplayer-mobile-play,
    #dplayer .dplayer-notice {
      z-index: 999997 !important;
    }

    /* 唔好畀其他浮層蓋住 controls */
    .min-screen-mark,
    .vplayer-recommend {
      display: none !important;
    }

    /* 帶返 bottomCtrl 出嚟 */
    #bottomCtrl {
      position: fixed !important;
      z-index: 999999 !important;
      bottom: 45px !important; /* 避開 DPlayer 控制列 */
      left: 0 !important;
      right: 0 !important;
      display: block !important; /* 覆蓋原本可能嘅 display: none */
      visibility: visible !important;
      opacity: 1;
      transition: opacity 0.3s ease !important;
      pointer-events: auto !important;
    }

    /* 滑鼠閒置時隱藏 */
    #bottomCtrl.tm-hide {
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Hide the integrated toggle along with its parent control bar. */
    #bottomCtrl.tm-hide #tm-video-full-window-toggle {
      visibility: hidden !important;
      pointer-events: none !important;
    }

    /* 確保 bottomCtrl 嘅彈出選單（例如高清度）唔會被遮擋或向下彈出畫面外 */
    #bottomCtrl .select-opt,
    #bottomCtrl .emoji-panel,
    #bottomCtrl .gift-block {
      bottom: 100% !important;
      top: auto !important;
    }
  `;

      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = css;
      document.documentElement.appendChild(style);
  }

  function applyLayout() {
      if (!wideMode) return false;

      const player = document.querySelector('#dplayer');
      const video = document.querySelector('#dplayerVideo, #dplayer video, video[name="videoElement"], video.centeredVideo');
      if (!player || !video) return false;

      // Avoid triggering resize on every chat or player mutation.
      if (document.getElementById(STYLE_ID) &&
          player === activePlayer && video === activeVideo) return true;

      addStyleOnce();
      activePlayer = player;
      activeVideo = video;
      player.classList.remove('dplayer-hide-controller');
      window.dispatchEvent(new Event('resize'));
      showControls();
      return true;
  }

  function resetControls() {
      clearTimeout(controlTimer);
      controlTimer = null;
      if (controlPlayer && addedShowController) {
          controlPlayer.classList.remove('dplayer-show-controller');
      }
      if (controlBottom) controlBottom.classList.remove('tm-hide');
      document.querySelector('#bottomCtrl')?.classList.remove('tm-hide');
      controlPlayer = null;
      controlBottom = null;
      addedShowController = false;
  }

  function updateButton() {
      const button = document.getElementById(TOGGLE_ID);
      if (!button) return;
      button.textContent = wideMode ? 'Wide ON' : 'Wide OFF';
      button.style.color = wideMode ? '#438aff' : '#fff';
      button.style.borderColor = wideMode ? '#438aff' : '#aaa';
      button.setAttribute('aria-pressed', String(wideMode));
      button.title = wideMode ? 'Restore original layout (F8)' : 'Enable wide video (F8)';
  }

  function setWideMode(enabled) {
      wideMode = enabled;
      GM_setValue(STORAGE_KEY, wideMode);
      updateButton();

      if (wideMode) {
          applyLayout();
      } else {
          resetControls();
          document.getElementById(STYLE_ID)?.remove();
          activePlayer = null;
          activeVideo = null;
          window.dispatchEvent(new Event('resize'));
      }
  }

  function createToggle() {
      const bar = document.querySelector('#bottomCtrl .bottomCtrlRight.inRoom');
      if (!bar || document.getElementById(TOGGLE_ID)) return false;

      const button = document.createElement('button');
      button.id = TOGGLE_ID;
      button.type = 'button';
      Object.assign(button.style, {
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: '0',
          boxSizing: 'border-box',
          height: '24px',
          margin: '0 8px',
          padding: '0 6px',
          border: '1px solid #aaa',
          borderRadius: '2px',
          background: 'transparent',
          color: '#fff',
          font: '12px Arial, sans-serif',
          whiteSpace: 'nowrap',
          verticalAlign: 'middle',
          cursor: 'pointer'
      });
      button.addEventListener('click', (e) => {
          e.stopPropagation();
          setWideMode(!wideMode);
      });

      // Put the toggle immediately before the existing fullscreen control.
      const fullscreen = bar.querySelector('.video-full');
      if (fullscreen && fullscreen.parentNode === bar) {
          bar.insertBefore(button, fullscreen);
      } else {
          bar.appendChild(button);
      }
      updateButton();
      return true;
  }

  function syncLayout() {
      const inserted = createToggle();
      if (wideMode && applyLayout() && inserted) showControls();
  }

  syncLayout();

  const observer = new MutationObserver(syncLayout);

  observer.observe(document.documentElement, {
      childList: true,
      subtree: true
  });

  // The toggle inherits the native bar's visibility in normal mode.
  // In wide mode, show all controls together and hide after 2.5 seconds.
  function showControls() {
      if (!wideMode) return;

      const player = document.querySelector('#dplayer');
      const bottomCtrl = document.querySelector('#bottomCtrl');

      if (player !== controlPlayer || bottomCtrl !== controlBottom) {
          resetControls();
          controlPlayer = player;
          controlBottom = bottomCtrl;
      }

      if (player) {
          player.classList.remove('dplayer-hide-controller');
          if (!player.classList.contains('dplayer-show-controller')) {
              player.classList.add('dplayer-show-controller');
              addedShowController = true;
          }
      }

      if (bottomCtrl) bottomCtrl.classList.remove('tm-hide');

      clearTimeout(controlTimer);
      controlTimer = setTimeout(() => {
          if (!wideMode) return;
          if (player && addedShowController) {
              player.classList.remove('dplayer-show-controller');
          }
          addedShowController = false;
          if (bottomCtrl) bottomCtrl.classList.add('tm-hide');
          controlTimer = null;
      }, 2500);
  }

  document.addEventListener('mousemove', showControls);
  document.addEventListener('pointerdown', showControls, { passive: true });

  // F8 and the visible toggle share one state.
  document.addEventListener('keydown', (e) => {
      if (e.key === 'F8' && !e.repeat) {
          e.preventDefault();
          setWideMode(!wideMode);
      }
  });
})();
