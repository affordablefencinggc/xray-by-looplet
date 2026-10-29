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
 *   Only when the network fails is the kept copy used, so an update is never hidden by the copy.
 * - A page opened with no connection and no copy of its own address gets the kept app page ("/").
 * - Nothing is invented: a file never kept gives a network error, as it would without this worker.
 */
"use strict";

var SHELL_CACHE = "xray-shell-v1";
var SHELL_PREFIX = "xray-shell-";
var SHELL_URL = "/";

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

function respond(request) {
  return fetch(request).then(function (response) {
    // Kept in the background; the answer is not held up by storage.
    keep(request, response);
    return response;
  }, function (networkError) {
    return fromCopy(request).then(function (hit) {
      if (hit) return hit;
      throw networkError;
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
  if (data.type !== "xray-shell-keep") return;
  var port = event.ports && event.ports[0];
  var work = keepUrls(data.urls).then(function (result) {
    if (port) port.postMessage(result);
  }, function (error) {
    if (port) port.postMessage({ kept: 0, failed: -1, error: String(error && error.message || error) });
  });
  if (event.waitUntil) event.waitUntil(work);
});

self.__xrayShell = { SHELL_CACHE: SHELL_CACHE, handles: handles, keepable: keepable };
