import { useEffect, useState } from 'react';

// Dark / light mode. The choice is saved on the user's account in MongoDB (nothing in browser storage).
// Light is the default; before login (or when logged out) the choice lasts only until the page reloads.
export function useTheme(saved?: 'light' | 'dark', onChange?: (t: 'light' | 'dark') => void) {
  const [dark, setDark] = useState(saved === 'dark');
  useEffect(() => { if (saved) setDark(saved === 'dark'); }, [saved]);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); }, [dark]);
  return {
    dark,
    toggle: () => { const next = !dark; setDark(next); onChange?.(next ? 'dark' : 'light'); },
  };
}
