/*
 * Live download wiring for the ClipFarm landing page.
 *
 * Installer filenames carry the version (e.g. "ClipFarm Setup 0.1.0.exe"), so they change
 * every release. Rather than hardcode names that rot, we read the latest GitHub Release at
 * page load and match assets by extension. No release yet → buttons fall back to the
 * Releases page and read "coming soon". Zero rebuilds needed when a new version ships.
 */
(function () {
  'use strict';

  var REPO = 'chzylee/clipfarm-releases';
  var RELEASES_PAGE = 'https://github.com/' + REPO + '/releases';
  var API = 'https://api.github.com/repos/' + REPO + '/releases/latest';

  // os key -> how to recognise its installer asset + how it reads in the UI
  var PLATFORMS = {
    win: { match: function (n) { return /\.exe$/i.test(n); }, label: 'Windows' },
    mac: { match: function (n) { return /\.dmg$/i.test(n); }, label: 'macOS' },
    linux: { match: function (n) { return /\.appimage$/i.test(n); }, label: 'Linux' }
  };

  function detectOS() {
    var ua = navigator.userAgent || '';
    if (/Windows|Win64|WOW64/i.test(ua)) return 'win';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
    if (/Linux|X11/i.test(ua)) return 'linux';
    return null;
  }

  function formatSize(bytes) {
    if (!bytes) return '';
    var mb = bytes / (1024 * 1024);
    return mb >= 1 ? mb.toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
  }

  // Pick the best asset for an OS. macOS may have arm64 + x64 dmgs — prefer the visitor's
  // architecture when the UA hints at it, otherwise take the first match.
  function pickAsset(assets, osKey) {
    var matches = assets.filter(function (a) { return PLATFORMS[osKey].match(a.name); });
    if (!matches.length) return null;
    if (osKey === 'mac') {
      var ua = navigator.userAgent || '';
      var wantsArm = /Mac/i.test(ua) && !/Intel/i.test(ua);
      var preferred = matches.filter(function (a) {
        return wantsArm ? /arm64|aarch64|universal/i.test(a.name) : /(x64|intel|x86_64)/i.test(a.name);
      });
      if (preferred.length) return preferred[0];
    }
    return matches[0];
  }

  function setDownloadCard(osKey, asset) {
    var card = document.querySelector('.dl-card[data-os="' + osKey + '"]');
    if (!card) return;
    var btn = card.querySelector('.dl-btn');
    var size = card.querySelector('.dl-size');
    if (asset) {
      btn.href = asset.browser_download_url;
      btn.textContent = 'Download';
      btn.removeAttribute('target'); // direct asset download, same tab is fine
      if (size) size.textContent = formatSize(asset.size);
    } else {
      btn.href = RELEASES_PAGE;
      btn.textContent = 'Coming soon';
      btn.classList.add('is-disabled');
      btn.setAttribute('target', '_blank');
      btn.setAttribute('rel', 'noopener');
      if (size) size.textContent = '';
    }
  }

  function setPrimary(osKey, asset) {
    var btn = document.getElementById('primary-download');
    var label = document.getElementById('primary-download-label');
    if (!btn || !label) return;
    if (asset && osKey) {
      btn.href = asset.browser_download_url;
      label.textContent = 'Download for ' + PLATFORMS[osKey].label;
      btn.removeAttribute('target');
    } else {
      btn.href = RELEASES_PAGE;
      label.textContent = 'View releases';
      btn.setAttribute('target', '_blank');
      btn.setAttribute('rel', 'noopener');
    }
  }

  function markDetected(osKey) {
    if (!osKey) return;
    var card = document.querySelector('.dl-card[data-os="' + osKey + '"]');
    if (card) card.classList.add('is-detected');
  }

  function noReleaseFallback(osKey) {
    setPrimary(null, null);
    Object.keys(PLATFORMS).forEach(function (k) { setDownloadCard(k, null); });
    markDetected(osKey);
    var meta = document.getElementById('download-version');
    if (meta) {
      meta.innerHTML = 'Builds are publishing soon — watch the repo on ' +
        '<a href="' + RELEASES_PAGE + '" target="_blank" rel="noopener">GitHub Releases</a> ' +
        'to grab the first release.';
    }
  }

  function applyRelease(release, osKey) {
    var assets = (release && release.assets) || [];
    var version = release && release.tag_name;

    var anyAsset = false;
    Object.keys(PLATFORMS).forEach(function (k) {
      var asset = pickAsset(assets, k);
      if (asset) anyAsset = true;
      setDownloadCard(k, asset);
    });

    if (!anyAsset) { noReleaseFallback(osKey); return; }

    var primaryAsset = osKey ? pickAsset(assets, osKey) : null;
    setPrimary(osKey, primaryAsset);
    markDetected(osKey);

    var meta = document.getElementById('download-version');
    if (meta && version) {
      meta.innerHTML = 'Latest release <strong>' + version + '</strong> · free to download · ' +
        'published on <a href="' + RELEASES_PAGE + '" target="_blank" rel="noopener">GitHub Releases</a>.';
    }
  }

  function init() {
    var osKey = detectOS();
    fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (res) {
        if (res.status === 404) return null; // no published release yet
        if (!res.ok) throw new Error('GitHub API ' + res.status);
        return res.json();
      })
      .then(function (release) {
        if (!release) { noReleaseFallback(osKey); return; }
        applyRelease(release, osKey);
      })
      .catch(function () {
        // network/rate-limit/etc — keep the static Releases-page links, just highlight the OS
        markDetected(osKey);
        setPrimary(null, null);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
