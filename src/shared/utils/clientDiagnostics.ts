// Privacy-preserving, bounded, session-memory diagnostics. No network,
// localStorage, URLs, query strings, user identifiers, or raw errors.
export type ClientFailureKind = 'render' | 'runtime' | 'unhandled-rejection' | 'chunk-load' | 'service-worker';
export type ClientFailure = Readonly<{ kind: ClientFailureKind; timestamp: number }>;
const failures: ClientFailure[] = [];
const maxEntries = 50;

export function recordClientFailure(kind: ClientFailureKind): void {
  failures.push({ kind, timestamp: Date.now() });
  if (failures.length > maxEntries) failures.shift();
}

export function getClientFailures(): ClientFailure[] {
  return failures.map(entry => ({ ...entry }));
}

export function installClientDiagnostics(target: Window): () => void {
  const runtime = () => recordClientFailure('runtime');
  const rejection = () => recordClientFailure('unhandled-rejection');
  const chunk = () => recordClientFailure('chunk-load');
  target.addEventListener('error', runtime);
  target.addEventListener('unhandledrejection', rejection);
  target.addEventListener('vite:preloadError', chunk);
  return () => {
    target.removeEventListener('error', runtime);
    target.removeEventListener('unhandledrejection', rejection);
    target.removeEventListener('vite:preloadError', chunk);
  };
}
