import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Header from './components/Header';
import Home from './components/Home';
import Blogs from './components/Blogs';
import Contact from './components/Contact';
import About from './components/About';

jest.mock('react-ga4', () => ({
  initialize: jest.fn(),
  send: jest.fn(),
  event: jest.fn(),
}));

test('real react-router-dom navigation switches between portfolio pages', () => {
  Element.prototype.scrollIntoView = jest.fn();

  render(
    <MemoryRouter initialEntries={['/']}>
      <Header theme="paper" changeTheme={jest.fn()} />
      <Routes>
        <Route path="/" element={<Home isDarkMode={false} />} />
        <Route path="/blogs" element={<Blogs isDarkMode={false} />} />
        <Route path="/contact" element={<Contact isDarkMode={false} />} />
        <Route path="/about" element={<About isDarkMode={false} />} />
      </Routes>
    </MemoryRouter>
  );

  expect(screen.getByRole('heading', { name: 'Work Experience' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'Blogs' }));
  expect(screen.getByRole('heading', { name: 'My Blogs' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'Contact' }));
  expect(screen.getByRole('heading', { name: 'Get In Touch' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'About' }));
  expect(screen.getByRole('heading', { name: 'Technical strengths' })).toBeInTheDocument();
});
