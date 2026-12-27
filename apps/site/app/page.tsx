import Link from 'next/link';
import { SyncDemo } from '../components/SyncDemo';

const replacements = [
  "Obsidian Sync",
  "Syncthing",
  "Free File Sync",
  "Dropbox",
  "Nextcloud",
  "Your ad-hoc rsync scripts",
];

export default function Home() {
  return <main id="main" className="home-main"><article>
    <h1>Uncomplicate file sync</h1>
    <p className="intro">Sync your files across Linux, Android, and iOS through a server you run yourself.</p>
    <p>Files stay in ordinary local folders you can open with the tools you already use. Changes sync in both directions, and file contents are encrypted before upload.</p>
    <p className="home-actions"><Link href="/docs/installation">Get started →</Link><Link href="/docs">Read the docs</Link></p>
    <SyncDemo />
    <h2>Nanosync replaces:</h2>
    <ul>
      {replacements.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
    <h2>Features:</h2>
    <p>Checked features are implemented.</p>
    <ul className="feature-checklist">
      <li><label><input type="checkbox" checked disabled /> Two-way sync</label></li>
      <li><label><input type="checkbox" checked disabled /> End-to-end encryption</label></li>
      <li><label><input type="checkbox" checked disabled /> Self-hostable</label></li>
      <li><label><input type="checkbox" checked disabled /> Linux CLI</label></li>
      <li><label><input type="checkbox" checked disabled /> Android 12+ app (debug validation build)</label></li>
      <li><label><input type="checkbox" checked disabled /> iOS 18+ app (source build; simulator-tested)</label></li>
      <li><label><input type="checkbox" checked disabled /> Vault jobs on Linux</label></li>
      <li><label><input type="checkbox" disabled /> Desktop App</label></li>
    </ul>

    <h2>A small place to start</h2>
    <p>Try a <Link href="/docs/first-sync">first sync between two demo folders</Link> on one Linux machine, then <Link href="/docs/mobile">connect a phone</Link> to the same vault once your server is reachable over HTTPS.</p>
    <h2>Install from the checkout</h2>
    <p>Linux x86-64: use the local Nix flake if you use Nix, or build with Bun.</p>
    <pre tabIndex={0}><code>{'# in the nanosync checkout, with Nix flakes enabled\nnix profile install .#nanosync\n\n# or build from source with Bun\nbun install\nbun run build:binary\n./dist/nanosync --help'}</code></pre>
    <p className="note">No release downloads are published yet. Build Android’s debug APK locally or build the iOS app from source with Xcode and Bun. There is no App Store release.</p>
    <p><Link href="/docs/installation">Installation notes →</Link></p>
  </article></main>;
}
