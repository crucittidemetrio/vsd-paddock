import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getSupabaseClient } from '../api/supabaseClient';

// Conteggio visite anonimo (19/12/2026): registra solo il percorso della
// pagina, con gli identificativi (VSD005, RACE017, uuid…) sostituiti da
// ":id" lato database. Nessun dato del pilota, nessun cookie. Serve a
// capire quali pagine si usano davvero prima di toglierne dal menu.
let last = null;
export function usePageViews() {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === last) return;
    last = pathname;
    const client = getSupabaseClient();
    if (!client) return;
    const t = setTimeout(() => {
      client.rpc('log_page_view', { p_path: pathname }).then(() => {}, () => {});
    }, 800);
    return () => clearTimeout(t);
  }, [pathname]);
}
