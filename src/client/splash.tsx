import './index.css';
import '@fontsource/kalam/700.css';
import '@fontsource/nunito-sans/600.css';
import '@fontsource/nunito-sans/700.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { IconArrowRight, IconEye, IconPalette, IconUsers } from '@tabler/icons-react';
import { loadApp } from './api';
import type { Challenge } from '../shared/types';

export const Splash = () => {
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  useEffect(() => {
    let active = true;
    void loadApp()
      .then((data) => {
        if (active) setChallenge(data.challenge);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => { active = false; };
  }, [loadNonce]);
  if (!challenge) return (
    <main className="feed-preview">
      <div className="feed-copy">
        <span className="brand"><span>PAINT</span><i>IT</i></span>
        {loadError ? (
          <>
            <p>We could not load this memory.</p>
            <button className="secondary-button" onClick={() => { setLoadError(false); setLoadNonce((value) => value + 1); }}>Try again</button>
          </>
        ) : <p>Preparing the memory…</p>}
      </div>
    </main>
  );
  return (
    <main className="feed-preview">
      <div className="feed-copy">
        <span className="eyebrow">{challenge.sourceType === 'community' ? 'COMMUNITY MEMORY' : "TODAY'S COLLECTIVE MEMORY"}</span>
        <span className="brand"><span>PAINT</span><i>IT</i></span>
        <h1>Memorize the colors.<br />Repaint what stays.</h1>
        <div className="feed-meta"><span><IconEye /> {challenge.previewDurationMs / 1000}s glimpse</span><span><IconPalette /> {challenge.regions.length} regions</span><span><IconUsers /> Real first attempts only</span></div>
        <button className="primary-button gold" onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}>Play this memory <IconArrowRight /></button>
      </div>
      <div className="feed-art paper-card"><img src={challenge.imageUrl} alt={challenge.title} /><span>{challenge.title}</span></div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(<StrictMode><Splash /></StrictMode>);
