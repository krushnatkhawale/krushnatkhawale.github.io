import { render, screen } from '@testing-library/react';
import Home from './Home';
import experiencesData from '../data/experience.json';
import educationData from '../data/education.json';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}));

test('renders profile summary, skills, work experience, and education from data files', () => {
  render(<Home isDarkMode={false} />);

  expect(screen.getByRole('heading', { name: 'Krushnat Khawale' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /more\.\./i })).toHaveAttribute('href', '/about');
  expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/krushnatkhawale');
  expect(screen.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute('href', 'https://www.linkedin.com/in/krushnatkhavale/');

  expect(screen.getByRole('heading', { name: 'Skills' })).toBeInTheDocument();
  expect(screen.getByText('Backend:')).toBeInTheDocument();
  expect(screen.getByText('Databases:')).toBeInTheDocument();

  expect(screen.getByRole('heading', { name: 'Work Experience' })).toBeInTheDocument();
  for (const exp of experiencesData) {
    expect(screen.getByText(`${exp.title} @ ${exp.company}`)).toBeInTheDocument();
    expect(screen.getByText(exp.time)).toBeInTheDocument();
  }

  expect(screen.getByRole('heading', { name: 'Education' })).toBeInTheDocument();
  for (const edu of educationData) {
    expect(screen.getByText(edu.title)).toBeInTheDocument();
    expect(screen.getByText(edu.field)).toBeInTheDocument();
  }
});
