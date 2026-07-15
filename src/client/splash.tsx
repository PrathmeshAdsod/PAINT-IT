import './index.css';
import '@fontsource/kalam/700.css';
import '@fontsource/nunito-sans/600.css';
import '@fontsource/nunito-sans/700.css';

import { requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { IconArrowRight, IconEye, IconPalette, IconUsers } from '@tabler/icons-react';
import { getDailyChallenge } from '../shared/challenges';

export const Splash = () => {
  const challenge = getDailyChallenge();
  return (
    <main className="feed-preview">
      <div className="feed-copy">
        <span className="eyebrow">TODAY'S COLLECTIVE MEMORY</span>
        <span className="brand"><span>PAINT</span><i>IT</i></span>
        <h1>Memorize the colors.<br />Repaint what stays.</h1>
        <div className="feed-meta"><span><IconEye /> {challenge.previewDurationMs / 1000}s glimpse</span><span><IconPalette /> {challenge.regions.length} regions</span><span><IconUsers /> Real first attempts only</span></div>
        <button className="primary-button gold" onClick={(event) => requestExpandedMode(event.nativeEvent, 'game')}>Play today's memory <IconArrowRight /></button>
      </div>
      <div className="feed-art paper-card"><img src={challenge.imageUrl} alt={challenge.title} /><span>{challenge.title}</span></div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(<StrictMode><Splash /></StrictMode>);
