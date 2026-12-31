import { fireEvent, render, screen, within } from '@testing-library/react';
import Blogs from './Blogs';
import blogsData from '../data/blogs.json';

test('sorts articles newest-first and provides a year navigator', () => {
  Element.prototype.scrollIntoView = jest.fn();
  render(<Blogs isDarkMode={false} />);

  const expectedSorted = [...blogsData].sort(
    (first, second) => Date.parse(second.date) - Date.parse(first.date)
  );
  const expectedYears = Array.from(
    new Set(expectedSorted.map((blog) => String(new Date(`${blog.date}T00:00:00`).getFullYear())))
  );

  const titles = Array.from(document.querySelectorAll('.blog-card-title a'))
    .map((link) => link.textContent);
  expect(titles).toEqual(expectedSorted.map((blog) => blog.title));

  const yearNavigation = screen.getByRole('navigation', { name: 'Browse articles by year' });
  const yearButtons = within(yearNavigation).getAllByRole('button');
  expect(yearButtons.map((button) => button.textContent)).toEqual(expectedYears);

  const targetYear = expectedYears[expectedYears.length - 1];
  fireEvent.click(within(yearNavigation).getByRole('button', { name: targetYear }));

  expect(document.getElementById(`blogs-year-${targetYear}`).scrollIntoView).toHaveBeenCalledWith(
    expect.objectContaining({ behavior: 'smooth', block: 'start' })
  );
  expect(within(yearNavigation).getByRole('button', { name: targetYear })).toHaveAttribute(
    'aria-current',
    'location'
  );
});
