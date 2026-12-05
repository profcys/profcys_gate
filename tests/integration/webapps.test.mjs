/**
 * 서비스별 web.app 주소 (Firebase Hosting 사이트) 자동 생성 — 메모리 Hosting 으로 검증
 */
import { describe, expect, it } from 'vitest';
import { ADMIN_PW, setup } from '../helpers.mjs';

describe('서비스별 web.app 주소', () => {
  it('서비스 등록 시 <서비스ID>.web.app 사이트를 만들고 포털 /go 로 연결한다', () => {
    const { g, ok } = setup();
    const r = ok('admin.services.create', { serviceName: 'AI 보고서', serviceId: 'ai-report', url: 'https://ai-report.web.app', mode: 'quick' });
    expect(r.webApp.ok).toBe(true);
    expect(r.service.webAppUrl).toBe('https://ai-report.web.app');
    expect(r.service.webAppStatus).toBe('READY');
    expect(g.platform.hosting.sites.get('ai-report')).toBe('https://profcys.web.app/go/ai-report');
  });

  it('기존 서비스 일괄 생성, 이름 선점 시 숫자 접미사, 재실행은 같은 사이트 유지', () => {
    const { g, ok } = setup();
    g.platform.hosting.createSite('mentor-matching'); // 다른 곳에서 선점된 것으로 가정 (목록에는 보이지만 우리 것이 아님)
    g.platform.hosting.sites.delete('mentor-matching');
    const taken = g.platform.hosting.createSite;
    g.platform.hosting.createSite = (id) => (id === 'mentor-matching' ? { ok: false, reason: 'TAKEN', message: 'exists' } : taken(id));
    const r = ok('admin.services.provisionWebApps', {});
    const byId = Object.fromEntries(r.results.map((x) => [x.serviceId, x]));
    expect(r.results.every((x) => x.ok)).toBe(true);
    expect(byId['common-work'].url).toBe('https://common-work.web.app');
    expect(byId['mentor-matching'].url).toBe('https://mentor-matching-2.web.app');
    expect(byId['startup-evaluation'].target).toBe('https://profcys.web.app/go/startup-evaluation');
    const again = ok('admin.services.provisionWebApps', { serviceIds: ['mentor-matching'] });
    expect(again.results[0].url).toBe('https://mentor-matching-2.web.app');
  });

  it('DIRECT 설정이면 원래 URL 로 연결하고, 한도 초과·API 오류는 등록을 막지 않고 오류로 표시한다', () => {
    const { g, ok } = setup();
    ok('admin.settings.save', { settings: { serviceWebAppTarget: 'DIRECT' }, reauthPassword: ADMIN_PW });
    const r = ok('admin.services.provisionWebApps', { serviceIds: ['common-work'] });
    expect(r.mode).toBe('DIRECT');
    expect(r.results[0].target).toMatch(/^https:\/\/script\.google\.com\/macros\/s\//);
    for (let i = 0; i < 40; i++) g.platform.hosting.sites.set('filler-' + i, null);
    const c = ok('admin.services.create', { serviceName: '한도', serviceId: 'limit-test', url: 'https://limit.web.app', mode: 'quick' });
    expect(c.service.serviceId).toBe('limit-test');
    expect(c.webApp.ok).toBe(false);
    expect(c.service.webAppStatus).toBe('ERROR');
  });

  it('최고관리자만 일괄 생성할 수 있다', () => {
    const { call, createUser } = setup();
    const u = createUser('plainuser');
    expect(call('admin.services.provisionWebApps', {}, u.token).ok).toBe(false);
  });
});
