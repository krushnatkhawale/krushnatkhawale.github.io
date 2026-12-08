import React, { useState } from 'react';
import BlogCard from './BlogCard';
import '../styles/Blogs.css';
import blogsData from '../data/blogs.json';

function Blogs({ isDarkMode, toggleDarkMode }) {
  const sortedBlogs = [...blogsData].sort(
    (first, second) => Date.parse(second.date) - Date.parse(first.date)
  );
  const blogsByYear = sortedBlogs.reduce((groups, blog) => {
    const year = new Date(`${blog.date}T00:00:00`).getFullYear();
    if (!groups[year]) groups[year] = [];
    groups[year].push(blog);
    return groups;
  }, {});
  const years = Object.keys(blogsByYear).sort((first, second) => Number(second) - Number(first));
  const [selectedYear, setSelectedYear] = useState(years[0]);

  const scrollToYear = (year) => {
    setSelectedYear(year);
    const target = document.getElementById(`blogs-year-${year}`);
    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  return (
    <section 
      id="blogs" 
      className={`blogs-section ${isDarkMode ? 'dark-mode' : 'light-mode'}`}
    >
      <div className="blogs-container">
        <h1 className="blogs-title">My Blogs</h1>
        <p className="blogs-subtitle">Articles and insights on web development, architecture, and technology</p>
        
        <div className="blogs-layout">
          <div className="blogs-years">
            {years.map((year) => (
              <section className="blogs-year-section" id={`blogs-year-${year}`} key={year}>
                <header className="blogs-year-heading">
                  <h2>{year}</h2>
                  <span>{blogsByYear[year].length} {blogsByYear[year].length === 1 ? 'article' : 'articles'}</span>
                </header>
                <div className="blogs-grid">
                  {blogsByYear[year].map(blog => (
                    <BlogCard key={blog.id} blog={blog} />
                  ))}
                </div>
              </section>
            ))}
          </div>

          <nav className="blogs-timeline" aria-label="Browse articles by year">
            <span className="blogs-timeline-label">JUMP TO</span>
            <ol>
              {years.map((year) => (
                <li key={year}>
                  <button
                    type="button"
                    className={selectedYear === year ? 'active' : ''}
                    aria-current={selectedYear === year ? 'location' : undefined}
                    onClick={() => scrollToYear(year)}
                  >
                    {year}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      </div>
    </section>
  );
}

export default Blogs;
