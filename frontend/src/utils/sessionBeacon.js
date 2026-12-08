/**
 * Minimal fetchLater() polyfill per Modern Web Guidance (full-session-analytics).
 * Uses fetch(..., { keepalive: true }) or navigator.sendBeacon() when the page
 * transitions to hidden or when activateAfter elapses.
 */
export function ensureFetchLaterPolyfill() {
  const host = typeof window !== 'undefined' ? window : null;
  if (!host) return () => ({ activated: false });

  if (typeof host.fetchLater === 'function') {
    return host.fetchLater;
  }

  host.fetchLater = function fetchLaterPolyfill(url, init = {}) {
    let timeoutHandle;
    let activated = false;

    function sendNow() {
      if (!(init.signal && init.signal.aborted)) {
        if (
          (typeof Request !== 'undefined' && 'keepalive' in Request.prototype) ||
          init.method !== 'POST' ||
          init.headers
        ) {
          if (typeof host.fetch === 'function') {
            host.fetch(url, Object.assign({}, init, { keepalive: true })).catch(() => {});
            activated = true;
          }
        } else if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          activated = navigator.sendBeacon(url, init.body);
        }
      }
      destroy();
    }

    function onVisibilityChange() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        sendNow();
      }
    }

    function destroy() {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      clearTimeout(timeoutHandle);
    }

    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      queueMicrotask(sendNow);
    } else {
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
      if (typeof init.activateAfter === 'number' && init.activateAfter >= 0) {
        timeoutHandle = setTimeout(sendNow, init.activateAfter);
      }
    }

    if (init.signal) {
      init.signal.addEventListener('abort', destroy, { once: true });
    }

    return {
      get activated() {
        return activated;
      }
    };
  };

  return host.fetchLater;
}

/**
 * Schedule an unload / background beacon via fetchLater(), aborting any prior queued beacon.
 */
export function scheduleSessionFinalizeBeacon({
  url,
  payload,
  previousController,
  activateAfterMs
}) {
  if (previousController) {
    previousController.abort();
  }

  const controller = new AbortController();
  const fetchLaterFn = ensureFetchLaterPolyfill();

  const options = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: controller.signal
  };

  if (typeof activateAfterMs === 'number') {
    options.activateAfter = activateAfterMs;
  }

  try {
    fetchLaterFn(url, options);
  } catch (_) {
    // Ignore quota or serialization errors so UI interaction is never blocked
  }

  return controller;
}
