/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "bc8210d50fc438c6a6340a9d1e6a4f23"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b26513c17db9aff1d045f453cd74aa7e"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7c5b6b34af8aa01552e821cc2bf035aa"
  }, {
    "url": "index.html",
    "revision": "852c7b17262df499e824c592a4facc21"
  }, {
    "url": "favicon.svg",
    "revision": "f3b5377feafa8be34faba126b7cfdfb0"
  }, {
    "url": "favicon.ico",
    "revision": "df1b455cfc15f70f1ab6b7bd68a17be0"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "2b07a180b21874ae64da3c3ab636c4d2"
  }, {
    "url": "src/assets/images/gpsfamily_hero_welcome_1798028039303.jpg",
    "revision": "c81012c6d1645de4ced01f22dadfce4c"
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/index-CDtRnaav.css",
    "revision": null
  }, {
    "url": "assets/index-BsDD5q91.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_1d2825c3.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "2b07a180b21874ae64da3c3ab636c4d2"
  }, {
    "url": "favicon.ico",
    "revision": "df1b455cfc15f70f1ab6b7bd68a17be0"
  }, {
    "url": "favicon.svg",
    "revision": "f3b5377feafa8be34faba126b7cfdfb0"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7c5b6b34af8aa01552e821cc2bf035aa"
  }, {
    "url": "pwa-512x512.png",
    "revision": "b26513c17db9aff1d045f453cd74aa7e"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "bc8210d50fc438c6a6340a9d1e6a4f23"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3f7e7f4994170d14e61751d5cd7f791e"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
