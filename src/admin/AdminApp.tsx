/** 관리자 전용 대시보드 (11장) — 메뉴 항목·권한 항목·통계 항목은 모두 DB 의 서비스 목록으로부터 동적으로 구성된다 */
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { isSuperAdmin, useAuth } from '../auth/AuthContext';
import { AppShell, StatCard, type Crumb, type NavItem, type NavSection } from '../layouts/AppShell';
import { api, errorText } from '../services/api';
import { subscribeRevision } from '../services/revision';
import { Alert, Badge, Empty, Icon, Loading } from '../components/ui';
import { fmtDateTime, ROLE_LABEL, SERVICE_STATUS_LABEL, INTEGRATION_LABEL } from '../utils/format';
import type { AdminService, Category, User } from '../types';
import { UsersPage, PermissionsPage } from './Users';
import { ServicesPage } from './Services';
import { AnnouncementsPage, BackupPage, CategoriesPage, QrPage, SettingsPage, UiSettingsPage } from './Content';
import { AccessLogsPage, AdminLogsPage, StatsPage } from './Logs';
import { ErrorScreen } from '../components/ErrorScreen';

import { AdminContext as Ctx, useAdmin } from './context';

export default function AdminApp() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [services, setServices] = useState<AdminService[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [allowedDomains, setAllowedDomains] = useState<string[]>([]);
  const [rev, setRev] = useState(0);
  const reloadServices = useCallback(async () => {
    const r = await api<{ services: AdminService[]; categories: Category[]; allowedServiceDomains: string[] }>('admin.services.list');
    setServices(r.services);
    setCategories(r.categories);
    setAllowedDomains(r.allowedServiceDomains);
  }, []);
  useEffect(() => {
    void reloadServices().catch(() => undefined);
    return subscribeRevision((r) => { setRev(r); void reloadServices().catch(() => undefined); });
  }, [reloadServices]);

  const sup = isSuperAdmin(user);
  const loc = useLocation();
  const draftCount = services.filter((x) => x.effectiveStatus === 'DRAFT').length;
  const sections: NavSection[] = [
    { label: '메인', items: [{ key: 'home', to: '/admin', end: true, icon: 'space_dashboard', label: '관리자 홈' }] },
    {
      label: '사용자',
      items: [
        { key: 'users', to: '/admin/users', end: true, icon: 'group', label: '사용자 계정 관리' },
        { key: 'users-new', to: '/admin/users/new', icon: 'person_add', label: '신규 사용자 등록' },
        { key: 'perm', to: '/admin/permissions', icon: 'rule', label: '서비스 접근 권한' },
      ],
    },
    {
      label: '서비스',
      items: [
        { key: 'svc', to: '/admin/services', icon: 'apps', label: '업무 서비스 관리', badge: services.length || undefined, badgeKind: 'blue' },
        ...(sup ? [
          { key: 'cat', to: '/admin/categories', icon: 'category', label: '서비스 카테고리', badge: categories.length || undefined, badgeKind: 'gray' },
          { key: 'ui', to: '/admin/ui', icon: 'dashboard_customize', label: '화면 구성 관리' },
        ] as NavItem[] : []),
        { key: 'ann', to: '/admin/announcements', icon: 'campaign', label: '공지사항 관리' },
      ],
    },
    {
      label: '운영·기록',
      items: [
        { key: 'stats', to: '/admin/stats', icon: 'monitoring', label: '운영 통계' },
        { key: 'alog', to: '/admin/logs/access', icon: 'history', label: '접속 기록' },
        ...(sup ? [{ key: 'mlog', to: '/admin/logs/admin', icon: 'manage_history', label: '관리자 작업 이력' } as NavItem] : []),
      ],
    },
    {
      label: '시스템',
      items: [
        ...(sup ? [
          { key: 'set', to: '/admin/settings', icon: 'settings', label: '시스템 설정' },
          { key: 'bak', to: '/admin/backup', icon: 'backup', label: '백업 및 내보내기' },
        ] as NavItem[] : []),
        { key: 'qr', to: '/admin/qr', icon: 'qr_code_2', label: '접속 QR코드' },
      ],
    },
  ];
  if (draftCount) sections[2].items[0] = { ...sections[2].items[0], badge: `초안 ${draftCount}`, badgeKind: 'orange' };
  const footer = (
    <div className="stack" style={{ gap: 4 }}>
      <Link className="nav-item" to="/"><span className="nav-icon"><Icon name="dashboard" /></span><span className="nav-text">사용자 대시보드 전환</span></Link>
      <button type="button" className="nav-item" onClick={async () => { await logout('로그아웃되었습니다.'); nav('/login'); }}><span className="nav-icon"><Icon name="logout" /></span><span className="nav-text">로그아웃</span></button>
    </div>
  );
  return (
    <Ctx.Provider value={{ services, categories, allowedDomains, reloadServices, rev }}>
      <AppShell sections={sections} crumbs={adminCrumbs(loc.pathname)} footer={footer}>
          <Routes>
            <Route index element={<AdminHome />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="users/new" element={<UsersPage createOnOpen />} />
            <Route path="permissions" element={<PermissionsPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="categories" element={sup ? <CategoriesPage /> : <Forbidden />} />
            <Route path="ui" element={sup ? <UiSettingsPage /> : <Forbidden />} />
            <Route path="announcements" element={<AnnouncementsPage />} />
            <Route path="logs/access" element={<AccessLogsPage />} />
            <Route path="logs/admin" element={sup ? <AdminLogsPage /> : <Forbidden />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="settings" element={sup ? <SettingsPage /> : <Forbidden />} />
            <Route path="backup" element={sup ? <BackupPage /> : <Forbidden />} />
            <Route path="qr" element={<QrPage />} />
            <Route path="*" element={<ErrorScreen code="404" title="페이지를 찾을 수 없습니다" message="관리자 메뉴에서 다시 선택하세요." />} />
          </Routes>
      </AppShell>
    </Ctx.Provider>
  );
}

const ADMIN_TITLES: [string, string, string][] = [
  ['users/new', '사용자', '신규 사용자 등록'],
  ['users', '사용자', '사용자 계정 관리'],
  ['permissions', '사용자', '서비스 접근 권한'],
  ['services', '서비스', '업무 서비스 관리'],
  ['categories', '서비스', '서비스 카테고리'],
  ['ui', '서비스', '화면 구성 관리'],
  ['announcements', '서비스', '공지사항 관리'],
  ['stats', '운영·기록', '운영 통계'],
  ['logs/access', '운영·기록', '접속 기록'],
  ['logs/admin', '운영·기록', '관리자 작업 이력'],
  ['settings', '시스템', '시스템 설정'],
  ['backup', '시스템', '백업 및 내보내기'],
  ['qr', '시스템', '접속 QR코드'],
];

function adminCrumbs(path: string): Crumb[] {
  const sub = path.replace(/^\/admin\/?/, '').replace(/\/$/, '');
  if (!sub) return [{ label: '관리자', to: '/admin' }, { label: '관리자 홈' }];
  const hit = ADMIN_TITLES.find(([p]) => sub === p);
  if (!hit) return [{ label: '관리자', to: '/admin' }];
  return [{ label: '관리자', to: '/admin' }, { label: hit[1] }, { label: hit[2] }];
}

function Forbidden() {
  return <Alert kind="error">최고관리자만 이용할 수 있는 메뉴입니다.</Alert>;
}

interface Overview {
  metrics: Record<string, number>;
  recentUsers: User[];
  recentLogins: User[];
  recentAdminLogs: { action: string; adminUsername: string; changeSummary: string; timestamp: number; targetUsername?: string; targetServiceId?: string }[];
  attention: { serviceId: string; serviceName: string; effectiveStatus: string; securityVerified: boolean; integrationStatus: string; isInitialService: boolean }[];
  serverTime: number;
}

function AdminHome() {
  const { rev } = useAdmin();
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Overview>('admin.overview').then(setD).catch((e) => setError(errorText(e)));
  }, [rev]);
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!d) return <Loading />;
  const m = d.metrics;
  type Tone = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'teal' | 'gray';
  const cards: [string, string, number, Tone, string?][] = [
    ['group', '전체 등록 사용자', m.totalUsers, 'blue', '/admin/users'], ['how_to_reg', '활성 사용자', m.activeUsers, 'green', '/admin/users'], ['person_off', '비활성 사용자', m.inactiveUsers, 'gray', '/admin/users'],
    ['login', '금일 로그인 사용자', m.todayLoginUsers, 'teal', '/admin/logs/access'], ['apps', '등록 업무 서비스', m.totalServices, 'purple', '/admin/services'], ['check_circle', '활성 업무 서비스', m.activeServices, 'green', '/admin/services'],
    ['open_in_new', '금일 서비스 접속', m.todayServiceLaunches, 'orange', '/admin/stats'], ['gpp_bad', '금일 로그인 실패', m.todayLoginFailures, 'red', '/admin/logs/access'],
  ];
  return (
    <>
      <div className="page-head"><div><h1>관리자 홈</h1><p>실제 데이터베이스 기준 수치입니다 · {fmtDateTime(d.serverTime)} 기준</p></div></div>
      <div className="stat-grid">
        {cards.map(([icon, label, v, tone, to]) => (
          <StatCard key={label} icon={icon} label={label} value={(v ?? 0).toLocaleString()} tone={tone} to={to} />
        ))}
      </div>
      <div className="panel">
        <div className="panel-title"><h3><Icon name="report" /> 서비스 점검·검토 필요 현황</h3><NavLink to="/admin/services" className="btn small secondary">서비스 관리</NavLink></div>
        {d.attention.length === 0 ? <Empty icon="verified" title="점검 또는 검토가 필요한 서비스가 없습니다." /> : (
          <div className="table-wrap"><table className="table"><thead><tr><th>서비스</th><th>상태</th><th>연동 상태</th><th>안내</th></tr></thead><tbody>
            {d.attention.map((a) => (
              <tr key={a.serviceId}>
                <td>{a.serviceName}<div className="small muted mono">{a.serviceId}</div></td>
                <td><Badge kind={a.effectiveStatus === 'MAINTENANCE' ? 'warn' : a.effectiveStatus === 'ACTIVE' ? 'ok' : undefined}>{SERVICE_STATUS_LABEL[a.effectiveStatus]}</Badge></td>
                <td className="small">{INTEGRATION_LABEL[a.integrationStatus] || a.integrationStatus}</td>
                <td className="small">{a.isInitialService && a.effectiveStatus === 'DRAFT' ? '초기 서비스: 보안·공개 검증 후 공개 승인 필요' : a.effectiveStatus === 'MAINTENANCE' ? '점검 중' : a.effectiveStatus === 'EXPIRED' ? '공개 종료일 경과' : '공개 중이나 보안 검증 미완료'}</td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </div>
      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="panel">
          <h3>최근 등록 사용자</h3>
          <UserMiniList users={d.recentUsers} field="createdAt" />
        </div>
        <div className="panel">
          <h3>최근 로그인 사용자</h3>
          <UserMiniList users={d.recentLogins} field="lastLoginAt" />
        </div>
      </div>
      {d.recentAdminLogs.length > 0 && (
        <div className="panel" style={{ marginTop: 16 }}>
          <div className="panel-title"><h3>최근 관리자 작업 이력</h3><NavLink to="/admin/logs/admin" className="btn small secondary">전체 보기</NavLink></div>
          <div className="table-wrap"><table className="table"><tbody>
            {d.recentAdminLogs.map((l, i) => (
              <tr key={i}><td className="nowrap small">{fmtDateTime(l.timestamp)}</td><td className="small">{l.adminUsername}</td><td><Badge>{l.action}</Badge></td><td className="small">{l.targetUsername || l.targetServiceId} {l.changeSummary}</td></tr>
            ))}
          </tbody></table></div>
        </div>
      )}
    </>
  );
}

function UserMiniList({ users, field }: { users: User[]; field: 'createdAt' | 'lastLoginAt' }) {
  if (!users.length) return <Empty icon="person" title="기록이 없습니다." />;
  return (
    <div className="table-wrap"><table className="table"><tbody>
      {users.map((u) => (
        <tr key={u.uid}><td>{u.displayName}<div className="small muted">{u.username}</div></td><td className="small">{ROLE_LABEL[u.role]}</td><td className="small nowrap">{fmtDateTime(u[field])}</td></tr>
      ))}
    </tbody></table></div>
  );
}
