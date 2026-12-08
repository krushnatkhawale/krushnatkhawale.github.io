import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

jest.mock('react-router-dom', () => {
  const ReactModule = jest.requireActual('react');
  const MockLink = ({ to, children, end, ...props }) => {
    void end;
    return <a href={to} {...props}>{children}</a>;
  };

  return {
    HashRouter: ({ children }) => <>{children}</>,
    Routes: ({ children }) => ReactModule.Children.toArray(children)[0].props.element,
    Route: () => null,
    useLocation: () => ({ pathname: '/', search: '', hash: '' }),
    Link: MockLink,
    NavLink: MockLink,
  };
});

jest.mock('react-ga4', () => ({
  initialize: jest.fn(),
  send: jest.fn(),
  event: jest.fn(),
}));

test('renders portfolio navigation and supports the available themes', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: /Krushnat Khawale/i })).toBeInTheDocument();
  expect(screen.getByRole('navigation', { name: /Main navigation/i })).toBeInTheDocument();

  const themePicker = screen.getByRole('combobox', { name: /Choose appearance theme/i });
  expect(themePicker.options).toHaveLength(5);

  fireEvent.change(themePicker, { target: { value: 'aurora' } });

  expect(document.documentElement).toHaveAttribute('data-theme', 'aurora');
  expect(localStorage.getItem('siteTheme')).toBe('aurora');
});
