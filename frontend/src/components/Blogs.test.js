import { fireEvent, render, screen, within } from '@testing-library/react';
import Blogs from './Blogs';

test('sorts articles newest-first and provides a year navigator', () => {
  Element.prototype.scrollIntoView = jest.fn();
  render(<Blogs isDarkMode={false} />);

  const titles = Array.from(document.querySelectorAll('.blog-card-title a'))
    .map((link) => link.textContent);
  expect(titles[0]).toMatch(/Spring Integration - automating file ingestion/i);
  expect(titles[1]).toMatch(/Blogify/);
  expect(titles[titles.length - 1]).toMatch(/OpenTracing/);

  const yearNavigation = screen.getByRole('navigation', { name: 'Browse articles by year' });
  const yearButtons = within(yearNavigation).getAllByRole('button');
  expect(yearButtons.map((button) => button.textContent)).toEqual(['2026', '2024', '2020']);

  fireEvent.click(within(yearNavigation).getByRole('button', { name: '2020' }));

  expect(document.getElementById('blogs-year-2020').scrollIntoView).toHaveBeenCalledWith(
    expect.objectContaining({ behavior: 'smooth', block: 'start' })
  );
  expect(within(yearNavigation).getByRole('button', { name: '2020' })).toHaveAttribute(
    'aria-current',
    'location'
  );
});
