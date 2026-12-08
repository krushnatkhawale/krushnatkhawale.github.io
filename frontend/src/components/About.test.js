import { fireEvent, render, screen, within } from '@testing-library/react';
import About from './About';

test('presents the career dashboard and public WakaTime charts', () => {
  render(<About isDarkMode={false} />);

  expect(screen.getByRole('heading', { name: 'Experience' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Technical strengths' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Associate Director' })).toBeInTheDocument();
  expect(screen.getByText('Backend engineering')).toBeInTheDocument();

  const telemetry = screen.getByRole('region', { name: /Coding telemetry/i });
  expect(within(telemetry).getAllByRole('img', { name: /WakaTime chart/i })).toHaveLength(4);

  fireEvent.click(screen.getByRole('button', { name: /Enlarge Languages WakaTime chart/i }));
  expect(screen.getByRole('dialog', { name: 'Languages' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /enlarged WakaTime chart/i })).toBeInTheDocument();

  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
