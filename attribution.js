/*
 * 유입 채널 태그 전달 (쿠키·외부 분석 도구 없음)
 * - SNS 링크의 ?utm_source=threads 등을 스토어 버튼 링크로 넘겨 설치 경로를 자동 측정한다.
 *   iOS: App Store Connect 캠페인(pt/ct) / Android: Play Install Referrer → GA4 first_user_source
 * - 블로그 → 메인 이동 시 유지되도록 utm_source/utm_medium만 sessionStorage(탭 종료 시 삭제)에 보관.
 * - utm이 없으면 처음 들어온 페이지의 document.referrer 호스트로 분류한다(쿠키·식별자 없음):
 *   google / naver / daum / bing → web_<엔진>(medium=organic), 그 외 사이트 → web_referral, 없음 → web_direct.
 *   (GSC는 네이버 유입을 못 보므로 Android 설치 리퍼러로라도 검색엔진별 설치를 나눠 본다)
 */
(function () {
  var PT = '128485963'; // App Store Connect provider token (Analytics > Campaigns 링크의 pt 값). 비어 있으면 iOS 태그 생략
  var KEY = 'fa_src';

  function clean(v) {
    return (v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20);
  }

  // 들어온 경로를 referrer 호스트로만 분류한다 (전체 URL·검색어는 쓰지 않음)
  function fromReferrer() {
    var host = '';
    try { host = new URL(document.referrer).hostname.toLowerCase(); } catch (e) { host = ''; }
    if (!host) return { s: 'direct', m: 'none' };
    if (host === window.location.hostname) return null; // 같은 사이트 안 이동: 판단 안 함
    if (/(^|\.)google\./.test(host)) return { s: 'google', m: 'organic' };
    if (/(^|\.)naver\.com$/.test(host)) return { s: 'naver', m: 'organic' };
    if (/(^|\.)daum\.net$/.test(host)) return { s: 'daum', m: 'organic' };
    if (/(^|\.)bing\.com$/.test(host)) return { s: 'bing', m: 'organic' };
    return { s: 'referral', m: 'referral' };
  }

  var params = new URLSearchParams(window.location.search);
  var src = clean(params.get('utm_source'));
  var med = clean(params.get('utm_medium'));
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    if (!src && saved && saved.s) {
      src = clean(saved.s); med = clean(saved.m);
    } else if (!src) {
      var ref = fromReferrer();
      if (ref) { src = ref.s; med = ref.m; }
    }
    if (src) sessionStorage.setItem(KEY, JSON.stringify({ s: src, m: med }));
  } catch (e) { /* storage 차단 환경: 이 페이지 기준으로만 태그 */ }
  if (!src) {
    var r = fromReferrer();
    src = r ? r.s : 'direct';
    if (r) med = r.m;
  }

  // 채널명은 iOS ct와 Android utm_source를 같은 값(web_threads, web_organic 등)으로 맞춘다
  var ct = ('web_' + src).slice(0, 30); // Apple ct 최대 30자
  var referrer = 'utm_source=' + ct + '&utm_medium=' + (med || 'landing') + '&utm_campaign=landing';

  function tag(url) {
    if (!url) return url;
    var sep = url.indexOf('?') === -1 ? '?' : '&';
    if (url.indexOf('apps.apple.com') !== -1) {
      if (!PT || url.indexOf('ct=') !== -1) return url;
      return url + sep + 'pt=' + PT + '&ct=' + ct + '&mt=8';
    }
    if (url.indexOf('play.google.com') !== -1) {
      if (url.indexOf('referrer=') !== -1) return url;
      return url + sep + 'referrer=' + encodeURIComponent(referrer);
    }
    return url;
  }

  function apply() {
    var links = document.querySelectorAll('a[href*="apps.apple.com"], a[href*="play.google.com"]');
    Array.prototype.forEach.call(links, function (a) {
      // 언어 전환(applyLang)이 data-href-*로 href를 다시 쓰므로 속성까지 함께 태그
      ['data-href-ko', 'data-href-en'].forEach(function (attr) {
        if (a.hasAttribute(attr)) a.setAttribute(attr, tag(a.getAttribute(attr)));
      });
      a.setAttribute('href', tag(a.getAttribute('href')));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
