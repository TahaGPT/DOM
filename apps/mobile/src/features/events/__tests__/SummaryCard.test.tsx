import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { emptyDraft } from '../createStore';
import { SummaryCard } from '../SummaryCard';

it('reflects the current draft: time, title, meeting point and distance', async () => {
  const d = {
    ...emptyDraft(new Date('2026-11-30T10:00:00+05:00')),
    title: 'Murree Breakfast Run',
    meet: { lat: 33.72, lng: 73.04, label: 'Shell, Zero Point' },
    route: { polyline: 'x', distanceM: 62000, durationS: 5400 },
  };
  await renderUI(<SummaryCard draft={d} />);
  const text = screen.getByTestId('event-summary-card');
  expect(text).toHaveTextContent(/Murree Breakfast Run · Meet: Shell, Zero Point · 62 km/);
  expect(text).toHaveTextContent(/^Sat/);
});

it('shows a placeholder title before one is typed', async () => {
  await renderUI(<SummaryCard draft={emptyDraft()} />);
  expect(screen.getByTestId('event-summary-card')).toHaveTextContent(/Untitled ride/);
});
