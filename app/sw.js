// Offline cache: everything the app needs is local, so cache it all on install.
var CACHE = "redflag-app-1.1.0";
var SHARE = "redflag-share"; // holds text shared from other apps until the page reads it
var FILES = ["./", "index.html", "styles.css", "app.js", "redflag.js", "evaluation.html", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE && k !== SHARE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  // Web Share Target (Android): handle the POST here so the shared text never goes to a server or into a URL.
  if (e.request.method === "POST" && url.pathname.endsWith("/share-target")) {
    e.respondWith(e.request.formData().then(function (fd) {
      var text = ["title", "text", "url"].map(function (k) { return fd.get(k); }).filter(Boolean).join("\n");
      return caches.open(SHARE).then(function (c) { return c.put(new URL("__shared", self.registration.scope).href, new Response(text)); });
    }).then(function () { return Response.redirect(new URL("index.html?shared=1", self.registration.scope).href, 303); }));
    return;
  }
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || fetch(e.request); }));
});
