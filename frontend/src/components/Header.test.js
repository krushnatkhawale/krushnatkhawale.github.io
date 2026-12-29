import { fireEvent, render, screen } from '@testing-library/react';
import Header from './Header';

jest.mock('react-router-dom', () => ({
  NavLink: ({ to, children, end, ...props }) => {
    void end;
    return <a href={to} {...props}>{children}</a>;
  },
}));

test('renders brand, navigation links, and dispatches theme changes', () => {
  const changeTheme = jest.fn();
  render(<Header theme="paper" changeTheme={changeTheme} />);

  expect(screen.getByRole('link', { name: 'Krushnat Khawale home' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Blogs' })).toHaveAttribute('href', '/blogs');
  expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
  expect(screen.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');

  const picker = screen.getByRole('combobox', { name: /Choose appearance theme/i });
  expect(picker).toHaveValue('paper');
  fireEvent.change(picker, { target: { value: 'obsidian' } });
  expect(changeTheme).toHaveBeenCalledWith('obsidian');
});
