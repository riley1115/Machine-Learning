import type { ReactNode } from 'react';

import logo from './assets/83191.jpg';
import dashboard from './assets/5c81c.svg';
import booths from './assets/8a77c.svg';
import analytics from './assets/b964d.svg';
import sessions from './assets/27288.svg';
import revenue from './assets/07bef.svg';
import users from './assets/6de3a.svg';
import settings from './assets/94441.svg';
import logout from './assets/7af99.svg';
import { delta, label } from './format';

const menu = [
  ['Dashboard', dashboard], ['Booth Management', booths], ['Analytics', analytics],
  ['Sessions', sessions], ['Revenue', revenue], ['Users', users],
];

export function Sidebar() {
  return <aside className="sidebar">
    <div className="brand">
      <img alt="" className="brand-logo" width="36" height="36" src={logo} />
      <div><strong>Memento</strong><small>Admin Portal</small></div>
    </div>
    <nav aria-label="Main menu" className="menu">
      <p className="menu-heading">Main menu</p>
      <ul className="menu-items">
        {menu.map(([title, icon]) => <li key={title}>
          {title === 'Analytics'
            ? <a href="/analytics" className="menu-item selected" aria-current="page"><img alt="" width="16" height="16" src={icon} />{title}</a>
            : <span className="menu-item"><img alt="" width="16" height="16" src={icon} />{title}</span>}
        </li>)}
      </ul>
    </nav>
    <div className="sidebar-bottom">
      <div className="settings-item"><span className="menu-item"><img alt="" width="16" height="16" src={settings} />Settings</span></div>
      <div className="account">
        <span className="avatar" aria-hidden="true">JD</span>
        <div><strong>John Doe</strong><small>Administrator</small></div>
        <img alt="" width="14" height="14" src={logout} />
      </div>
    </div>
  </aside>;
}

export function Badge({ value, className = '' }: { value: string; className?: string }) {
  return <span className={`badge ${value} ${className}`}>{label(value)}</span>;
}

export function Variance({ value, describe = false }: { value: number | null; describe?: boolean }) {
  const type = value === null || value === 0 ? '' : value < 0 ? 'shortage' : 'overage';
  return <span className={`variance ${type}`}>{delta(value)}{describe && type && <small>{label(type)}</small>}</span>;
}

export function Panel({ title, description, children, className = '', side }: {
  title: string; description?: string; children: ReactNode; className?: string; side?: ReactNode;
}) {
  return <section className={`card panel ${className}`}>
    <header className="panel-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{side}</header>
    {children}
  </section>;
}

export function Table({ caption, headers, children, className = '' }: {
  caption: string; headers: string[]; children: ReactNode; className?: string;
}) {
  return <div className={`table-scroll ${className}`} tabIndex={0} role="region" aria-label={caption}>
    <table><caption className="sr-only">{caption}</caption>
      <thead><tr>{headers.map((head, index) => <th scope="col" key={index}>{head || <span className="sr-only">Actions</span>}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}
