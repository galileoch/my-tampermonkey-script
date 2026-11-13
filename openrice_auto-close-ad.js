// ==UserScript==
// @name         OpenRice - Auto Close Adblock Popup
// @namespace    https://github.com/galileoch/my-tampermonkey-script
// @version      1.0.0
// @description  Automatically click the close button on OpenRice's anti-adblock popup.
// @match        https://www.openrice.com/*
// @match        https://openrice.com/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const POPUP_CLOSE_SELECTOR =
        '.fc-ab-root .fc-ab-dialog[aria-label="Please allow ads on our site"] button.fc-close[aria-label="Close"]';

    const clickedButtons = new WeakSet();
    let scanScheduled = false;

    function closeAdPopup() {
        const closeButton = document.querySelector(POPUP_CLOSE_SELECTOR);
        if (!closeButton || clickedButtons.has(closeButton)) return;

        // Let the site's own close handler remove the popup and overlay.
        clickedButtons.add(closeButton);
        closeButton.click();
        console.debug('[OpenRice] Anti-adblock popup close clicked.');
    }

    function scheduleScan() {
        if (scanScheduled) return;
        scanScheduled = true;
        queueMicrotask(() => {
            scanScheduled = false;
            closeAdPopup();
        });
    }

    function start() {
        closeAdPopup();
        new MutationObserver(scheduleScan).observe(document.documentElement, {
            childList: true,
            subtree: true,
        });
    }

    if (document.documentElement) {
        start();
    } else {
        document.addEventListener('DOMContentLoaded', start, { once: true });
    }
})();
