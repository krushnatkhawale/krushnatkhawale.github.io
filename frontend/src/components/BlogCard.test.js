import { render, screen } from '@testing-library/react';
import BlogCard from './BlogCard';

test('shows scannable article details without the description', () => {
  render(
    <BlogCard
      blog={{
        id: 1,
        title: 'A practical guide to Spring',
        description: 'This longer summary should not be displayed in the card.',
        date: '2024-01-05',
        category: 'Backend',
        link: 'https://example.com/article',
        tags: ['Java', 'Spring', 'Testing', 'Architecture'],
      }}
    />
  );

  expect(screen.getByRole('link', { name: 'A practical guide to Spring' })).toHaveAttribute(
    'href',
    'https://example.com/article'
  );
  expect(screen.getByText('Backend')).toBeInTheDocument();
  expect(screen.getByText('January 5, 2024')).toBeInTheDocument();
  expect(screen.getByText('Java')).toBeInTheDocument();
  expect(screen.getByText('+1')).toBeInTheDocument();
  expect(screen.queryByText(/longer summary should not be displayed/i)).not.toBeInTheDocument();
});
