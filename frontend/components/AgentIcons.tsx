/** Crisp circular agent badges inspired by the overlapping "Connect" pill UI. */

export function ClaudeMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#D97757" />
      <g stroke="#FFF8F3" strokeWidth="1.65" strokeLinecap="round">
        <line x1="12" y1="5.2" x2="12" y2="18.8" />
        <line x1="5.2" y1="12" x2="18.8" y2="12" />
        <line x1="7.2" y1="7.2" x2="16.8" y2="16.8" />
        <line x1="16.8" y1="7.2" x2="7.2" y2="16.8" />
      </g>
    </svg>
  );
}

export function AntigravityMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#F4F4F5" />
      <path d="M12 5.4 17.8 17h-3.1l-2.7-5.7L9.3 17H6.2L12 5.4Z" fill="#09090B" />
      <circle cx="12" cy="15.7" r="1.55" fill="#4285F4" />
    </svg>
  );
}

export function CodexMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#F4F4F5" />
      <path
        d="M12 5.2 17.8 8.6v6.8L12 18.8l-5.8-3.4V8.6L12 5.2Z"
        fill="#09090B"
      />
      <path d="m9.6 10.2 2.2 1.8-2.2 1.8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="12.6" y1="13.8" x2="14.9" y2="13.8" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function OpenCodeMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#F4F4F5" />
      <rect x="7" y="6.8" width="10" height="10.4" rx="2.2" fill="#09090B" />
      <rect x="9.6" y="9.4" width="4.8" height="5.2" rx="0.9" fill="#F4F4F5" />
    </svg>
  );
}

export function CursorMark({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#F4F4F5" />
      <path d="M12 5.2 17.8 8.6v6.8L12 18.8l-5.8-3.4V8.6L12 5.2Z" stroke="#09090B" strokeWidth="1.5" fill="none" />
      <path d="M12 5.2v6.8l5.8-3.4M12 12l-5.8-3.4" stroke="#09090B" strokeWidth="1.3" />
      <path d="M12 12v6.8l5.8-3.4V8.6L12 12Z" fill="#09090B" />
    </svg>
  );
}
