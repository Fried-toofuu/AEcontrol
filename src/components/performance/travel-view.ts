import type { InjectionKey, Ref } from 'vue';
import { isNavigationFailure, NavigationFailureType, type RouteLocationRaw, type Router } from 'vue-router';

export type TravelMetric = 'actuation' | 'rt' | 'deadzone';

/** Navigation and the existing Travel tools share one display metric; it never changes device data. */
export const TRAVEL_VIEW: InjectionKey<Ref<TravelMetric>> = Symbol('travel-view');

interface TravelNavigation {
  fullPath: string;
  metric: TravelMetric;
  view: Ref<TravelMetric>;
}

// Draft dialogs retry their route after the original navigation has been refused.
// Capture only the current attempt so cancelling cannot affect later deep links.
const pending = new WeakMap<Router, TravelNavigation>();
export function captureTravelNavigation(router: Router, fullPath: string): TravelNavigation | undefined {
  const intent = pending.get(router);
  return intent?.fullPath === fullPath ? intent : undefined;
}

export async function navigateTravel(
  router: Router,
  to: RouteLocationRaw,
  intent?: Pick<TravelNavigation, 'metric' | 'view'>,
): Promise<void> {
  const attempt = intent ? { ...intent, fullPath: router.resolve(to).fullPath } : undefined;
  if (attempt) pending.set(router, attempt);
  try {
    const failure = await router.push(to);
    if (attempt && (!failure || isNavigationFailure(failure, NavigationFailureType.duplicated))
      && router.currentRoute.value.fullPath === attempt.fullPath) {
      attempt.view.value = attempt.metric;
    }
  } finally {
    if (attempt && pending.get(router) === attempt) pending.delete(router);
  }
}
