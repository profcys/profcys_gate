/**
 * 공통 앱 셸 — 좌측 세로 사이드바(섹션 라벨·아이콘 메뉴·배지) + 상단 헤더 바 + 브레드크럼.
 * 사용자 대시보드와 관리자 화면이 같은 셸을 사용한다. 1024px 미만에서는 사이드바가 서랍(drawer)으로 바뀐다.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AppHeader } from './AppHeader';
import { Icon, Logo } from '../components/ui';
import type { NotificationItem } from '../types';

export interface NavItem {
  key: string;
  label: string;
  icon: string;
  /** 링크 대상. onClick 만 있는 항목(예: 서비스 실행)은 버튼으로 표시한다 */
  to?: string;
  end?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  badge?: ReactNode;
  badgeKind?: 'blue' | 'green' | 'orange' | 'red' | 'gray';
  /** 아이콘 배경색 (업무 서비스 고유 색상) */
  color?: string;
  title?: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export interface Crumb {
  label: string;
  to?: string;
}

interface Props {
  sections: NavSection[];
  crumbs: Crumb[];
  footer?: ReactNode;
  notifications?: NotificationItem[];
  onNotificationsSeen?: () => void;
  /** 임베드 화면처럼 본문을 꽉 채워야 할 때 */
  flush?: boolean;
  children: ReactNode;
}

export function AppShell({ sections, crumbs, footer, notifications, onNotificationsSeen, flush, children }: Props) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  // 화면 이동 시 모바일 서랍 닫기
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [open]);

  return (
    <div className={`shell${open ? ' nav-open' : ''}`}>
      <a className="skip-link" href="#main">본문 바로가기</a>
      <aside className="sidebar" aria-label="주 메뉴">
        <div className="sidebar-brand">
          <Logo to="/" />
          <button type="button" className="icon-btn small sidebar-close" onClick={() => setOpen(false)} aria-label="메뉴 닫기"><Icon name="close" /></button>
        </div>
        <nav className="sidebar-nav">
          {sections.filter((s) => s.items.length > 0).map((s) => (
            <div key={s.label} className="nav-section">
              <div className="nav-label">{s.label}</div>
              {s.items.map((it) => <SideItem key={it.key} item={it} onDone={() => setOpen(false)} />)}
            </div>
          ))}
        </nav>
        {footer && <div className="sidebar-foot">{footer}</div>}
      </aside>
      {open && <div className="shell-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className="shell-body">
        <AppHeader notifications={notifications} onNotificationsSeen={onNotificationsSeen} onMenuToggle={() => setOpen((o) => !o)} menuOpen={open} />
        <main className={`shell-content${flush ? ' flush' : ''}`} id="main">
          {crumbs.length > 0 && <Breadcrumbs crumbs={crumbs} />}
          {children}
        </main>
      </div>
    </div>
  );
}

function SideItem({ item, onDone }: { item: NavItem; onDone: () => void }) {
  const inner = (
    <>
      <span className="nav-icon" style={item.color ? { ['--svc' as string]: item.color } : undefined} data-color={item.color ? '' : undefined}>
        <Icon name={item.icon} />
      </span>
      <span className="nav-text">{item.label}</span>
      {item.badge != null && item.badge !== '' && <span className={`nav-badge ${item.badgeKind || 'blue'}`}>{item.badge}</span>}
    </>
  );
  if (item.to) {
    return <NavLink className="nav-item" to={item.to} end={item.end} title={item.title} onClick={onDone}>{inner}</NavLink>;
  }
  return (
    <button type="button" className="nav-item" title={item.title} disabled={item.disabled} onClick={() => { item.onClick?.(); onDone(); }}>
      {inner}
    </button>
  );
}

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav className="crumbs" aria-label="현재 위치">
      <ol>
        <li><Link to="/" aria-label="홈"><Icon name="home" /></Link></li>
        {crumbs.map((c, i) => (
          <li key={i} aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
            <Icon name="chevron_right" />
            {c.to && i < crumbs.length - 1 ? <Link to={c.to}>{c.label}</Link> : <span>{c.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** KPI 통계 카드 — 색 배경 아이콘 + 수치 + 보조 설명 */
export function StatCard({ icon, label, value, tone = 'blue', hint, to, onClick, pressed }: { icon: string; label: string; value: ReactNode; tone?: 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'teal' | 'gray'; hint?: ReactNode; to?: string; onClick?: () => void; pressed?: boolean }) {
  const body = (
    <>
      <span className={`stat-icon ${tone}`} aria-hidden="true"><Icon name={icon} /></span>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </>
  );
  if (to) return <Link className="stat-card" to={to}>{body}</Link>;
  if (onClick) return <button type="button" className="stat-card" onClick={onClick} aria-pressed={pressed}>{body}</button>;
  return <div className="stat-card">{body}</div>;
}
