import { useEffect, useRef, useState } from 'react';
import './CompletionCheck.css';

// Only an actual inactive-to-active transition celebrates. Already completed
// records remain static when the list mounts, filters or remounts.
export default function CompletionCheck({ active, size = 16, effects = true }) {
  const previous = useRef(active);
  const [justCompleted, setJustCompleted] = useState(false);
  useEffect(() => {
    if (active && !previous.current) setJustCompleted(true);
    if (!active) setJustCompleted(false);
    previous.current = active;
  }, [active]);
  useEffect(() => {
    if (!justCompleted) return undefined;
    const timer = setTimeout(() => setJustCompleted(false), 700);
    return () => clearTimeout(timer);
  }, [justCompleted]);
  if (!active) return null;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
    className={justCompleted ? 'dn-completion-check is-just-completed' : 'dn-completion-check'}>
    {justCompleted && effects && <g className="dn-completion-effects" strokeWidth="1.3">
      <circle className="dn-completion-ring" cx="12" cy="12" r="8.5" />
      <path className="dn-completion-sparks" d="M12 1v2M23 12h-2M12 23v-2M1 12h2M4 4l1.5 1.5M20 4l-1.5 1.5M4 20l1.5-1.5M20 20l-1.5-1.5" />
    </g>}
    <path className="dn-completion-stroke" d="m20 6-11 11-5-5" />
  </svg>;
}
