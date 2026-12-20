/* ZiBrat Android bridge.
 * Hanya disisipkan ke salinan index.html saat build APK (lihat build-apk.yml).
 * Di browser biasa window.ZiBratAndroid tidak ada, jadi file ini tidak melakukan apa-apa.
 * WebView Android tidak menjalankan <a download>, navigator.share(files) dan
 * navigator.clipboard.write(gambar), jadi ketiganya dialihkan ke fungsi native.
 */
(function () {
  var B = window.ZiBratAndroid;
  if (!B) return;

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result);
        resolve(s.slice(s.indexOf(',') + 1));
      };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(blob);
    });
  }

  // 1) SIMPAN: <a download href="blob:..."> -> simpan ke Galeri (Pictures/ZiBrat)
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    var href = a.href || '';
    if (a.hasAttribute('download') && href.indexOf('blob:') === 0) {
      fetch(href)
        .then(function (r) { return r.blob(); })
        .then(blobToBase64)
        .then(function (b64) {
          B.saveImage(b64, a.getAttribute('download') || 'zibrat.png');
        })
        .catch(function () {});
      return;
    }
    return origClick.apply(this, arguments);
  };

  // 2) BAGIKAN: navigator.share({files}) -> share sheet Android
  function define(obj, key, value) {
    try {
      Object.defineProperty(obj, key, { value: value, configurable: true, writable: true });
    } catch (e) {
      try { obj[key] = value; } catch (e2) {}
    }
  }

  define(navigator, 'canShare', function (data) {
    return !!(data && data.files && data.files.length);
  });

  define(navigator, 'share', function (data) {
    var f = data && data.files && data.files[0];
    if (!f) return Promise.reject(new TypeError('Hanya berbagi file gambar yang didukung'));
    return blobToBase64(f).then(function (b64) {
      if (!B.shareImage(b64, f.name || 'zibrat.png')) throw new Error('share gagal');
    });
  });

  // 3) SALIN: navigator.clipboard.write([ClipboardItem{image/png}]) -> clipboard Android
  if (!window.ClipboardItem) {
    window.ClipboardItem = function (items) {
      this._items = items;
      this.types = Object.keys(items);
    };
    window.ClipboardItem.prototype.getType = function (type) {
      return Promise.resolve(this._items[type]);
    };
  }

  var clip = navigator.clipboard;
  if (clip) {
    define(clip, 'write', function (items) {
      var item = items && items[0];
      if (!item) return Promise.reject(new TypeError('Tidak ada data'));
      var type = (item.types || []).filter(function (t) { return t.indexOf('image/') === 0; })[0];
      if (!type) return Promise.reject(new DOMException('Tipe tidak didukung', 'NotAllowedError'));
      return item.getType(type).then(blobToBase64).then(function (b64) {
        if (!B.copyImage(b64)) throw new Error('salin gagal');
      });
    });
  }
})();
