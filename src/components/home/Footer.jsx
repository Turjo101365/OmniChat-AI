import Logo from '../Logo';
import { Database } from 'lucide-react';
import { Link } from 'react-router-dom';
import { REPO_URL } from '../Navbar';

/** The footer of the home page. */
export function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 text-sm text-mute sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-4">
          <Logo />
          <span className="text-xs">MIT licence · by Tanmoy Chowdhury Turjo</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
          <Link to="/chat" className="hover:text-ink">Chat</Link>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="hover:text-ink">GitHub</a>
          <a href={`${REPO_URL}/blob/main/docs/DOCUMENTATION.md`} target="_blank" rel="noopener noreferrer" className="hover:text-ink">
            Docs
          </a>
          {import.meta.env.DEV && (
            <a href="http://localhost:8090" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-ink">
              <Database className="h-3.5 w-3.5" /> phpMyAdmin
            </a>
          )}
        </nav>
      </div>
    </footer>
  );
}
