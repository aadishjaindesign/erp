import { useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

// Each screen of the lead desk (Dashboard, Saved leads, New lead steps, lead popup, Admission form…)
// lives in the URL, so every click adds one history entry and Back (browser or page) goes back one step.
//
//   push({ view: 'saved-leads' })  open a screen: adds a history entry
//   back({ lead: null })           return to a screen: steps back if that is where we came from, else replaces
//   replace({ step: '2' })         change the URL without adding a step
//
// A value of null / '' removes the key. Other keys stay as they are.

const buildSearch = (changes) => {
  const p = new URLSearchParams(window.location.search);
  Object.entries(changes).forEach(([k, v]) => {
    if (v === null || v === undefined || v === '') p.delete(k);
    else p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

// React Router keeps our own state under `usr`; `prevSearch` is the URL of the entry this one was pushed from
const currentEntryState = () => window.history.state?.usr || null;

export function useUrlState() {
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const push = useCallback(
    (changes) => {
      const search = buildSearch(changes);
      if (search === window.location.search) return;
      navigate({ search }, { state: { prevSearch: window.location.search } });
    },
    [navigate]
  );

  const replace = useCallback(
    (changes) => {
      const search = buildSearch(changes);
      if (search === window.location.search) return;
      navigate({ search }, { replace: true, state: currentEntryState() });
    },
    [navigate]
  );

  const back = useCallback(
    (changes) => {
      const search = buildSearch(changes);
      if (search === window.location.search) return;
      if (currentEntryState()?.prevSearch === search) navigate(-1);
      else navigate({ search }, { replace: true, state: currentEntryState() });
    },
    [navigate]
  );

  return { params, push, replace, back };
}

// True when there is an earlier page of this app in the tab's history to go back to
export const canGoBackInApp = () => (window.history.state?.idx ?? 0) > 0;
