export function StatusPill({ ready, keyName }) {
  return ready ? (
    <span className="chip border-ok/25 bg-ok-soft text-ok">
      <span className="h-1.5 w-1.5 rounded-full bg-ok" />
      Ready
    </span>
  ) : (
    <span className="chip border-warn/25 bg-warn-soft text-warn" title={keyName ? `Set ${keyName} on the server` : undefined}>
      <span className="h-1.5 w-1.5 rounded-full bg-warn" />
      Needs a key
    </span>
  );
}

export function SectionHead({ label, title, text }) {
  return (
    <div className="max-w-2xl">
      <p className="label !text-accent">{label}</p>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h2>
      {text && <p className="mt-3 text-base leading-7 text-mute">{text}</p>}
    </div>
  );
}
