import { useState } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './lib/theme';
import { LibraryProvider } from './lib/library';
import { Nav } from './components/Nav';
import { ListenOverlay } from './components/ListenOverlay';
import Home from './pages/Home';
import SearchPage from './pages/SearchPage';
import Ragas from './pages/Ragas';
import RagaDetail from './pages/RagaDetail';
import Talas from './pages/Talas';
import TalaDetail from './pages/TalaDetail';
import SongDetail from './pages/SongDetail';
import Library from './pages/Library';
import Settings from './pages/Settings';
import About from './pages/About';
import Analyse from './pages/Analyse';
import { IS_STATIC } from './lib/api';

function Footer() {
  return (
    <footer className="footer">
      <div className="container stack gap-12">
        <div className="row between wrap gap-16">
          <div className="row gap-12 wrap">
            <strong style={{ color: 'var(--ink-2)', fontWeight: 500 }}>Enna Ragam?</strong>
            <span className="tamil">என்ன ராகம்?</span>
            <span>· Hear the music. Discover the raga.</span>
          </div>
          <div className="row gap-16 wrap">
            <Link to="/about">About &amp; sources</Link>
            <Link to="/settings">Settings</Link>
            <a href="https://github.com/nk12Kumar/enna-ragam" target="_blank" rel="noreferrer">Source</a>
          </div>
        </div>
        <p style={{ margin: 0, maxWidth: '78ch' }}>
          Raga scales, tala structure and song metadata are compiled from Wikipedia articles cited on each entry.
          Recognition uses AudD when a token is configured; raga and tala estimations are clearly labelled as guesses.
          {IS_STATIC && ' This build is the static edition: search and reference work, live listening does not.'}
        </p>
      </div>
    </footer>
  );
}

function Shell() {
  const [listenOpen, setListenOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="shell">
      <Nav onListen={() => setListenOpen(true)} />
      <main className="main" key={location.pathname}>
        <Routes>
          <Route path="/" element={<Home onListen={() => setListenOpen(true)} />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/ragas" element={<Ragas />} />
          <Route path="/ragas/:id" element={<RagaDetail />} />
          <Route path="/talas" element={<Talas />} />
          <Route path="/talas/:id" element={<TalaDetail />} />
          <Route path="/songs/:id" element={<SongDetail />} />
          <Route path="/library" element={<Library />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/about" element={<About />} />
          <Route path="/analyse" element={<Analyse />} />
          <Route path="*" element={<div className="container section"><h2 className="h2">Page not found</h2><p className="lede"><Link to="/" style={{ color: 'var(--accent-soft)' }}>Back to the listening room</Link></p></div>} />
        </Routes>
      </main>
      <Footer />
      <ListenOverlay open={listenOpen} onClose={() => setListenOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LibraryProvider>
        <Shell />
      </LibraryProvider>
    </ThemeProvider>
  );
}
