/*
 * X-Ray app-shell service worker (B-05: an airplane-mode restart opens the app).
 *
 * Hand-written, no library. It keeps a copy of the files the app itself loaded from this site
 * (the page, its scripts, styles, fonts and images) so the app can open again with no connection.
 * The person's work is not here: drawings, photos and records stay in the app's own storage.
 *
 * Rules:
 * - Only GET requests to this same site are handled. Server calls (/api/, sign-in, the dev-only
 *   /__app-env), the development server's reconnect ping and partial (Range) requests are never
 *   answered from the copy: they always go to the network and fail plainly when it is down.
 * - Network first: when the site answers, its answer is used and a complete (200) answer is kept.
 *   When the network fails, or gives no answer within NETWORK_WAIT_MS while a kept copy exists, the
 *   copy is used, and for the next OFFLINE_HOLD_MS the copy answers first (the network is still tried
 *   in the background and refreshes the copy). A connection that hangs instead of failing (a weak
 *   signal, a captive portal) therefore costs one wait, not one wait per file.
 * - A page opened with no connection and no copy of its own address gets the kept app page ("/").
 * - Nothing is invented: a file never kept gives a network error, as it would without this worker.
 */
"use strict";

var SHELL_PREFIX = "xray-shell-";
var SHELL_BUILD = (function () {
  try {
    var v = new URL(self.location.href).searchParams.get("v");
    return v && /^[0-9a-zA-Z._-]{4,64}$/.test(v) ? v : "";
  } catch (e) {
    return "";
  }
})();
var SHELL_CACHE = SHELL_BUILD ? SHELL_PREFIX + SHELL_BUILD : "xray-shell-v1";
var SHELL_URL = "/";
var NETWORK_WAIT_MS = self.__xrayShellNetworkWaitMs || 8000;
var OFFLINE_HOLD_MS = self.__xrayShellOfflineHoldMs || 30000;
var lastNetworkFailure = 0;

function networkSeemsDown() {
  if (self.navigator && self.navigator.onLine === false) return true;
  return lastNetworkFailure !== 0 && Date.now() - lastNetworkFailure < OFFLINE_HOLD_MS;
}

function sameSite(url) {
  return url.origin === self.location.origin;
}

/** Paths that must always reach the server (or fail): never stored, never answered from the copy. */
function neverKept(url) {
  var path = url.pathname;
  return path.indexOf("/api/") === 0 || path === "/api" ||
    path.indexOf("/auth/") === 0 ||
    path === "/__app-env" ||
    path === "/xray-sw.js";
}

/** Decides whether this worker answers a request at all. Exposed on self for the tests. */
function handles(request) {
  if (request.method !== "GET") return false;
  var url = new URL(request.url);
  if (!sameSite(url)) return false;
  if (neverKept(url)) return false;
  if (request.headers.get("range")) return false;
  // The development server's "is the server back?" ping must fail when it is down, or the page reloads forever.
  var accept = request.headers.get("accept") || "";
  if (accept.indexOf("text/x-vite-ping") !== -1) return false;
  return true;
}

function keepable(response) {
  return !!response && response.status === 200 && (response.type === "basic" || response.type === "default");
}

function keep(request, response) {
  if (!keepable(response)) return Promise.resolve(false);
  var copy = response.clone();
  return caches.open(SHELL_CACHE).then(function (cache) {
    return cache.put(request, copy).then(function () { return true; });
  }).catch(function () { return false; });
}

function fromCopy(request) {
  return caches.open(SHELL_CACHE).then(function (cache) {
    return cache.match(request, { ignoreVary: true }).then(function (hit) {
      if (hit) return hit;
      if (request.mode === "navigate") return cache.match(SHELL_URL, { ignoreVary: true });
      return undefined;
    });
  });
}

function fromNetwork(request) {
  return fetch(request).then(function (response) {
    lastNetworkFailure = 0;
    // Kept in the background; the answer is not held up by storage.
    keep(request, response);
    return response;
  }, function (networkError) {
    lastNetworkFailure = Date.now();
    throw networkError;
  });
}

function respond(request) {
  // #199: Page navigations must always try the live server first when online so one reload after
  // deploying a new build always loads the new commit instead of serving a stale cached index HTML.
  var isNavigate = request.mode === "navigate";
  if (networkSeemsDown() && (!isNavigate || (self.navigator && self.navigator.onLine === false))) {
    return fromCopy(request).then(function (hit) {
      if (!hit) return fromNetwork(request);
      fromNetwork(request).catch(function () { /* still down: the copy already answered */ });
      return hit;
    });
  }
  return new Promise(function (resolve, reject) {
    var settled = false;
    var timer = setTimeout(function () {
      fromCopy(request).then(function (hit) {
        if (!hit || settled) return;
        settled = true;
        lastNetworkFailure = Date.now();
        resolve(hit);
      });
    }, NETWORK_WAIT_MS);
    fromNetwork(request).then(function (response) {
      clearTimeout(timer);
      if (!settled) { settled = true; resolve(response); }
    }, function (networkError) {
      clearTimeout(timer);
      fromCopy(request).then(function (hit) {
        if (settled) return;
        settled = true;
        if (hit) resolve(hit); else reject(networkError);
      }, function () { if (!settled) { settled = true; reject(networkError); } });
    });
  });
}

/** Keeps a list of this site's files the page already loaded before this worker took charge. */
function keepUrls(urls) {
  var list = Array.isArray(urls) ? urls : [];
  var wanted = [];
  var seen = {};
  for (var i = 0; i < list.length; i++) {
    var url;
    try { url = new URL(String(list[i]), self.location.origin); } catch (e) { continue; }
    url.hash = "";
    var request = new Request(url.href, { method: "GET" });
    if (!handles(request) || seen[url.href]) continue;
    seen[url.href] = true;
    wanted.push(url.href);
  }
  var kept = 0;
  var failed = 0;
  return caches.open(SHELL_CACHE).then(function (cache) {
    return Promise.all(wanted.map(function (href) {
      return fetch(href, { credentials: "same-origin" }).then(function (response) {
        if (!keepable(response)) { failed++; return; }
        return cache.put(href, response).then(function () { kept++; }, function () { failed++; });
      }, function () { failed++; });
    }));
  }).then(function () {
    return { kept: kept, failed: failed, skipped: list.length - wanted.length };
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return fetch(SHELL_URL, { credentials: "same-origin" }).then(function (response) {
        if (keepable(response)) return cache.put(SHELL_URL, response);
      }, function () { /* offline install: the page will send its files once this worker runs */ });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(names.filter(function (name) {
        return name.indexOf(SHELL_PREFIX) === 0 && name !== SHELL_CACHE;
      }).map(function (name) { return caches.delete(name); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  if (!handles(event.request)) return;
  event.respondWith(respond(event.request));
});

self.addEventListener("message", function (event) {
  var data = event.data || {};
  var port = event.ports && event.ports[0];
  if (data.type === "xray-shell-purge") {
    var purge = caches.keys().then(function (names) {
      return Promise.all(names.filter(function (name) {
        return name.indexOf(SHELL_PREFIX) === 0;
      }).map(function (name) { return caches.delete(name); }));
    }).then(function () {
      if (port) port.postMessage({ purged: true });
    });
    if (event.waitUntil) event.waitUntil(purge);
    return;
  }
  if (data.type !== "xray-shell-keep") return;
  var work = keepUrls(data.urls).then(function (result) {
    if (port) port.postMessage(result);
  }, function (error) {
    if (port) port.postMessage({ kept: 0, failed: -1, error: String(error && error.message || error) });
  });
  if (event.waitUntil) event.waitUntil(work);
});

self.__xrayShell = { SHELL_CACHE: SHELL_CACHE, handles: handles, keepable: keepable };
