export type LoadingRequestStatus = 'loading' | 'ready' | 'error';

export function showInitialBrandLoader(input: {
  session: 'loading' | 'authenticated' | 'terminal';
  awaitingInitialData: boolean;
}) {
  return input.session === 'loading' || (input.session === 'authenticated' && input.awaitingInitialData);
}

export function teamLoadingPresentation(status: LoadingRequestStatus, itemCount: number, searching: boolean) {
  const skeleton = status === 'loading' && itemCount === 0;
  return {
    skeleton,
    keepResults: itemCount > 0,
    busy: status === 'loading' || searching,
    desktopRows: skeleton ? 3 : 0,
    mobileCards: skeleton ? 2 : 0,
  };
}

export function teamAddCapacityDecision(status: LoadingRequestStatus, availableSeats: number | null) {
  if (status !== 'ready' || availableSeats === null) return 'unavailable' as const;
  return availableSeats > 0 ? 'open' as const : 'no-seats' as const;
}

export function loadingMotionPolicy(reducedMotion: boolean) {
  return { shimmer: !reducedMotion };
}

export function capacityAlertPresentation(reducedMotion: boolean) {
  return reducedMotion ? 'static' as const : 'pulse' as const;
}
