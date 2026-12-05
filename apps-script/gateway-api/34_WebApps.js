/**
 * PROFCYS Gateway API — 서비스별 web.app 주소 (Firebase Hosting 사이트)
 * 파일: apps-script/gateway-api/34_WebApps.js
 *
 * 서비스를 등록하면 같은 Firebase 프로젝트에 Hosting 사이트 profcys-<서비스ID> 를 만들고,
 * https://<사이트>.web.app 접속을 다음 중 한 곳으로 보낸다 (설정 serviceWebAppTarget).
 *   PORTAL (기본): 포털 /go/<서비스ID> — 로그인·권한 확인 후 서비스 실행 (통합 인증 유지)
 *   DIRECT       : 서비스 원래 URL 로 바로 이동 (포털 권한 확인 없음)
 * Spark(무료) 요금제에서 프로젝트당 Hosting 사이트는 최대 36개(포털 1개 포함)이다.
 * 사이트 이름은 전 세계에서 고유하므로 이미 쓰이고 있으면 -2, -3 … 을 붙인다.
 */

const WEBAPP_SITE_LIMIT_ = 36;
const WEBAPP_PREFIX_ = ''; // 관리자 요청(2026-12-06): profcys- 접두어 없이 <서비스ID>.web.app

function webAppTargetMode_() {
  const m = (getSettings_() || {}).serviceWebAppTarget;
  return m === 'DIRECT' ? 'DIRECT' : 'PORTAL';
}

function portalBaseUrl_() {
  const s = getSettings_() || {};
  return String(s.portalUrl || platform_().props.get('PROFCYS_PORTAL_URL') || 'https://profcys.web.app').replace(/\/+$/, '');
}

function webAppTargetUrl_(service, mode) {
  return mode === 'DIRECT' ? service.url : portalBaseUrl_() + '/go/' + encodeURIComponent(service.serviceId);
}

/** 사이트 ID 후보: 소문자·숫자·하이픈, 30자 이내, 하이픈으로 끝나지 않음 */
function webAppSiteCandidates_(serviceId) {
  let base = (WEBAPP_PREFIX_ + String(serviceId).toLowerCase().replace(/[^a-z0-9-]/g, '-')).replace(/-+/g, '-').replace(/^-+/, '').substring(0, 30).replace(/-+$/, '');
  if (!/^[a-z]/.test(base)) base = ('svc-' + base).substring(0, 30).replace(/-+$/, '');
  if (base.length < 6) base = base + '-app';
  const out = [base];
  for (let i = 2; i <= 9; i++) out.push(base.substring(0, 28).replace(/-+$/, '') + '-' + i);
  return out;
}

/**
 * 서비스 하나의 web.app 주소를 만들거나(없으면) 이동 대상을 갱신한다. 실패해도 예외를 던지지 않고 결과를 반환한다.
 * @return {{serviceId, ok, siteId?, url?, target?, error?}}
 */
function provisionServiceWebApp_(service, opts) {
  opts = opts || {};
  const hosting = platform_().hosting;
  const mode = webAppTargetMode_();
  const result = { serviceId: service.serviceId, ok: false };
  const patch = { webAppUpdatedAt: now_() };
  try {
    if (!hosting) fail_('SERVER_NOT_CONFIGURED', 'Hosting 연동을 사용할 수 없습니다.');
    let siteId = service.webAppSiteId || '';
    if (!siteId) {
      const owned = hosting.listSites();
      if (owned.length >= WEBAPP_SITE_LIMIT_) fail_('WEBAPP_LIMIT', '무료 요금제의 Hosting 사이트 한도(' + WEBAPP_SITE_LIMIT_ + '개)에 도달했습니다.');
      const candidates = webAppSiteCandidates_(service.serviceId);
      for (let i = 0; i < candidates.length && !siteId; i++) {
        if (owned.indexOf(candidates[i]) >= 0) { siteId = candidates[i]; break; } // 이미 이 프로젝트 소유 (재시도)
        const r = hosting.createSite(candidates[i]);
        if (r.ok) siteId = candidates[i];
        else if (r.reason !== 'TAKEN') fail_('WEBAPP_CREATE_FAILED', 'web.app 사이트를 만들지 못했습니다: ' + r.message);
      }
      if (!siteId) fail_('WEBAPP_NAME_TAKEN', '사용 가능한 web.app 이름을 찾지 못했습니다.');
    }
    const target = webAppTargetUrl_(service, mode);
    if (!/^https:\/\//.test(String(target || ''))) fail_('WEBAPP_TARGET_INVALID', '이동할 주소가 올바르지 않습니다.');
    if (opts.force || service.webAppSiteId !== siteId || service.webAppTarget !== target || service.webAppStatus !== 'READY') {
      hosting.deployRedirect(siteId, target);
    }
    Object.assign(patch, { webAppSiteId: siteId, webAppUrl: 'https://' + siteId + '.web.app', webAppTarget: target, webAppMode: mode, webAppStatus: 'READY', webAppError: '' });
    Object.assign(result, { ok: true, siteId: siteId, url: patch.webAppUrl, target: target });
  } catch (e) {
    Object.assign(patch, { webAppStatus: 'ERROR', webAppError: String(e.message || e).substring(0, 200) });
    if (e.siteId) patch.webAppSiteId = e.siteId;
    result.error = patch.webAppError;
  }
  try {
    const doc = platform_().store.get(COL.SERVICES, service.serviceId);
    if (doc) platform_().store.update(COL.SERVICES, doc._id, patch, doc._v);
  } catch (e) { console.error('webApp patch failed', service.serviceId, e.message); }
  return result;
}

/** 관리자: 선택한(없으면 전체) 서비스의 web.app 주소 일괄 생성·갱신 */
function apiServicesProvisionWebApps_(ctx, p) {
  requireSuperAdmin_(ctx);
  cacheInvalidate_('catalog');
  let services = loadCatalog_().services;
  if (Array.isArray(p.serviceIds) && p.serviceIds.length) services = services.filter(function (s) { return p.serviceIds.indexOf(s.serviceId) >= 0; });
  const results = services.map(function (s) { return provisionServiceWebApp_(s, { force: !!p.force }); });
  cacheInvalidate_('catalog');
  const okCount = results.filter(function (r) { return r.ok; }).length;
  logAdmin_(ctx.user, 'SERVICE_WEBAPP_PROVISION', { changeSummary: 'web.app 주소 생성·갱신 ' + okCount + '/' + results.length + '건 (' + webAppTargetMode_() + ')' });
  bumpRevision_();
  return { results: results, mode: webAppTargetMode_() };
}
