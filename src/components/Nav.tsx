import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTheme } from '../lib/theme';
import { Book, Cycle, Heart, Logo, Moon, Search, Sun, Mic } from './icons';

const links = [
  { to: '/ragas', label: 'Ragas' },
  { to: '/talas', label: 'Talas' },
  { to: '/library', label: 'Library' },
  { to: '/about', label: 'About' },
];

export function Nav({ onListen }: { onListen: () => void }) {
  const { theme, toggle } = useTheme();
  const location = useLocation();

  return (
    <>
      <header className="topbar">
        <div className="container topbar-inner">
          <Link to="/" className="brand" aria-label="Enna Ragam? home">
            <Logo size={34} />
            <span className="brand-text">
              <span className="brand-name">Enna Ragam?</span>
              <span className="brand-tamil">என்ன ராகம்?</span>
            </span>
          </Link>

          <nav className="nav" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive || location.pathname.startsWith(`${l.to}/`) ? 'active' : '')}>
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="row gap-8" style={{ marginLeft: 'auto' }}>
            <Link to="/search" className="icon-btn" aria-label="Search">
              <Search size={18} />
            </Link>
            <button type="button" className="icon-btn" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onListen} style={{ gap: 7 }}>
              <Mic size={16} /> Listen
            </button>
          </div>
        </div>
      </header>

      <nav className="bottomnav" aria-label="Mobile">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          <Mic size={19} /><span>Listen</span>
        </NavLink>
        <NavLink to="/ragas" className={({ isActive }) => (isActive ? 'active' : '')}>
          <Book size={19} /><span>Ragas</span>
        </NavLink>
        <NavLink to="/talas" className={({ isActive }) => (isActive ? 'active' : '')}>
          <Cycle size={19} /><span>Talas</span>
        </NavLink>
        <NavLink to="/library" className={({ isActive }) => (isActive ? 'active' : '')}>
          <Heart size={19} /><span>Library</span>
        </NavLink>
      </nav>
    </>
  );
}
