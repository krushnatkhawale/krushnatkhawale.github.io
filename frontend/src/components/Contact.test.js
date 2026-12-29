import { render, screen } from '@testing-library/react';
import Contact from './Contact';

test('renders all contact channels with expected links and security attributes', () => {
  render(<Contact isDarkMode={false} />);

  expect(screen.getByRole('heading', { name: 'Get In Touch' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Email/i })).toHaveAttribute('href', 'mailto:krushnatkhawale@gmail.com');

  const linkedin = screen.getByRole('link', { name: /LinkedIn/i });
  expect(linkedin).toHaveAttribute('href', 'https://www.linkedin.com/in/krushnatkhavale/');
  expect(linkedin).toHaveAttribute('rel', 'noopener noreferrer');

  const github = screen.getByRole('link', { name: /GitHub/i });
  expect(github).toHaveAttribute('href', 'https://github.com/krushnatkhawale');
  expect(github).toHaveAttribute('rel', 'noopener noreferrer');

  const twitter = screen.getByRole('link', { name: /X \(Twitter\)/i });
  expect(twitter).toHaveAttribute('href', 'https://x.com/krushnatkhavale');
  expect(twitter).toHaveAttribute('rel', 'noopener noreferrer');
});
