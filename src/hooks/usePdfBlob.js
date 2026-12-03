import { useEffect, useRef, useState } from 'react';

/** Builds the PDF in the background once `q` is on screen, so Share is instant. */
export function usePdfBlob(q, build) {
  const [state, setState] = useState({ blob: null, busy: false, error: null });
  const buildRef = useRef(build);
  buildRef.current = build;

  useEffect(() => {
    if (!q) return undefined;
    let dead = false;
    setState({ blob: null, busy: true, error: null });
    const t = setTimeout(async () => {
      try {
        const blob = await buildRef.current();
        if (!dead) setState({ blob, busy: false, error: null });
      } catch (error) {
        console.error('PDF build failed:', error);
        if (!dead) setState({ blob: null, busy: false, error });
      }
    }, 600); // let fonts and the logo finish painting
    return () => { dead = true; clearTimeout(t); };
  }, [q]);

  return state;
}
