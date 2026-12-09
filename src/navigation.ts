export type MenuName = 'settings' | 'export' | 'restore' | 'gallery';

export type View =
  | { kind: 'home' }
  | { kind: 'tab'; id: string }
  | { kind: 'menu'; menu: MenuName };

export interface NavState {
  ft: true;
  depth: number;
  view: View;
}

/** Reads the view encoded in the URL hash. Unknown values fall back home. */
export function parseView(hash: string): View {
  const value = hash.replace(/^#\/?/, '');
  if (!value) return { kind: 'home' };
  if (value === 'settings' || value === 'export' || value === 'restore' || value === 'gallery') {
    return { kind: 'menu', menu: value };
  }
  if (value.startsWith('tab/')) {
    const id = decodeURIComponent(value.slice(4));
    if (id) return { kind: 'tab', id };
  }
  return { kind: 'home' };
}

export function viewHash(view: View): string {
  if (view.kind === 'home') return '#/';
  if (view.kind === 'menu') return `#/${view.menu}`;
  return `#/tab/${encodeURIComponent(view.id)}`;
}

export function navState(): NavState | null {
  if (typeof history === 'undefined') return null;
  const state = history.state as Partial<NavState> | null;
  return state && state.ft === true ? (state as NavState) : null;
}

export function historyDepth(): number {
  return navState()?.depth ?? 0;
}

export function pushView(view: View): void {
  const depth = historyDepth() + 1;
  history.pushState({ ft: true, depth, view } satisfies NavState, '', viewHash(view));
}

export function replaceView(view: View): void {
  const depth = historyDepth();
  history.replaceState({ ft: true, depth, view } satisfies NavState, '', viewHash(view));
}

/** Returns true when the browser went back; false when there was nothing in-app to go back to. */
export function goBack(): boolean {
  if (historyDepth() > 0) {
    history.back();
    return true;
  }
  return false;
}
