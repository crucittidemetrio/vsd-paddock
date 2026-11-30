import { useEffect, useState } from 'react';
import SearchDialog from './SearchDialog';
import './Search.css';

function isTypingTarget(el) {
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/** Top bar button; Ctrl+K (Cmd+K) or "/" open the search from anywhere. */
export default function SearchLauncher() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      const shortcut = (e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === 'k';
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !isTypingTarget(e.target);
      if (!shortcut && !slash) return;
      e.preventDefault();
      setOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button type="button" className="search-launcher" onClick={() => setOpen(true)} aria-label="Cerca nel sito">
        <span className="search-launcher-icon" aria-hidden="true">⌕</span>
        <span className="search-launcher-text">Cerca…</span>
        <kbd className="search-launcher-kbd">Ctrl K</kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  );
}
