// Tiny shared store so the Agent Card toggles can gate the observation modes
// in the Task Graph. Islands are separate React roots, so React context won't
// cross them; a module-level store with useSyncExternalStore does.
import { useSyncExternalStore } from 'react';

export interface CardCaps {
	streaming: boolean;
	pushNotifications: boolean;
}

let caps: CardCaps = { streaming: true, pushNotifications: true };
const listeners = new Set<() => void>();

export function setCaps(next: Partial<CardCaps>) {
	caps = { ...caps, ...next };
	listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
	listeners.add(l);
	return () => listeners.delete(l);
}

export function useCaps(): CardCaps {
	return useSyncExternalStore(subscribe, () => caps, () => caps);
}
