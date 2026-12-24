import ThemeToggle from '../ThemeToggle';
import { BarChart3, User } from 'lucide-react';
import { Link } from 'react-router-dom';

/** The part of the sidebar that shows who is signed in and whether history is saved. */
export function SidebarAccount({ status, user }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-rule px-3 py-3">
      <Link
        to="/account"
        className="flex min-w-0 items-center gap-2.5 rounded-lg p-1 -m-1 hover:bg-soft"
        title={user?.guest ? 'Private guest session: create an account to keep it' : 'Your account'}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-rule-strong bg-panel text-mute">
          <User className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink">{!user ? 'Account' : user.guest ? 'Guest session' : user.name}</p>
          <p className="flex items-center gap-1.5 truncate text-[11px] text-mute" title={status.text}>
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.dot}`} />
            <span className="truncate">{status.text}</span>
          </p>
        </div>
      </Link>
      <div className="flex shrink-0 items-center gap-1">
        <Link
          to="/usage"
          aria-label="Usage"
          title="Tokens and cost"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-rule-strong bg-panel text-mute transition hover:border-ink/30 hover:text-ink"
        >
          <BarChart3 className="h-4 w-4" />
        </Link>
        <ThemeToggle />
      </div>
    </div>
  );
}
