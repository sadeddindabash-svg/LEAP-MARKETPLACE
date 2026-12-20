// patch-opp-brand-tabs: one tab per main brand, the brand with the most models needing parts first; only that brand's cars show
import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import OpportunitiesPage from './OpportunitiesPage';
import { LangContext } from './langContext';

const model = (id, name, garage = 0) => ({ id, name, years: '2022', kind: 'none', demand: { garage, searches: 1, quotes: 0, emptySearches: 0 }, categories: [], missing: [], mine: 0, hiring: null });
const DATA = {
  mainBrands: ['GEELY', 'CHERY', 'BYD'], unmatched: [], ownCategories: false, categories: [], weeklyEmail: true, bonusesWon: [],
  totals: { models: 6, none: 6, few: 0, cat: 0, hiring: 0, buyers: 3 },
  brands: [
    { id: 1, name: 'BYD', models: [model(11, 'Song')] },
    { id: 2, name: 'GEELY', models: [model(21, 'Azkarra', 3), model(22, 'Cityray'), model(23, 'Coolray')] },
    { id: 3, name: 'CHERY', models: [model(31, 'Tiggo 7'), model(32, 'Tiggo 8')] },
  ],
};
const TopBar = ({ title, tabs }) => (
  <div><h1>{title}</h1>{tabs && tabs.tabs.map((t) => <button key={t.id} data-testid="brand-tab" aria-pressed={t.id === tabs.activeId} onClick={() => tabs.onSelect(t.id)}>{t.label} {t.count}</button>)}</div>
);
it('brand tabs: most models first, one brand at a time, remembered', async () => {
  window.localStorage.clear();
  globalThis.fetch = vi.fn(async () => ({ ok: true, json: async () => DATA }));
  const { unmount } = render(<LangContext.Provider value={{ lang: 'en', t: {}, toggle() {}, setLang() {} }}><OpportunitiesPage TopBar={TopBar} /></LangContext.Provider>);
  await waitFor(() => screen.getAllByTestId('brand-tab'));
  expect(screen.getAllByTestId('brand-tab').map((b) => b.textContent)).toEqual(['GEELY 3', 'CHERY 2', 'BYD 1']);
  expect(screen.getAllByTestId('gap-card')).toHaveLength(3);
  expect(screen.getByText('GEELY Azkarra')).toBeInTheDocument();
  fireEvent.click(screen.getAllByTestId('brand-tab')[1]);
  expect(screen.getAllByTestId('gap-card')).toHaveLength(2);
  expect(screen.queryByText('GEELY Azkarra')).toBeNull();
  unmount();
  render(<LangContext.Provider value={{ lang: 'en', t: {}, toggle() {}, setLang() {} }}><OpportunitiesPage TopBar={TopBar} /></LangContext.Provider>);
  await waitFor(() => screen.getAllByTestId('gap-card'));
  expect(screen.getAllByTestId('gap-card')).toHaveLength(2);      // CHERY again
});
