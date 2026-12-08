import React from 'react';

function BlogCard({ blog }) {
  if (!blog) {
    return null;
  }

  const { id, title, date, category, link, tags = [] } = blog;
  const visibleTags = tags.slice(0, 3);
  const extraTags = tags.length - visibleTags.length;

  const formatDate = (dateString) => {
    const options = { year: 'numeric', month: 'long', day: 'numeric' };
    return new Date(dateString).toLocaleDateString('en-US', options);
  };

  return (
    <article className="blog-card" key={id}>
      <div className="blog-card-header">
        <span className="blog-category">{category}</span>
        <h2 className="blog-card-title">
          <a href={link} target="_blank" rel="noopener noreferrer">{title}</a>
        </h2>
      </div>

      <div className="blog-card-meta">
        <time className="blog-date" dateTime={date}>{formatDate(date)}</time>
      </div>

      {visibleTags.length > 0 && (
        <div className="blog-tags">
          {visibleTags.map((tag) => (
            <span key={tag} className="blog-tag">{tag}</span>
          ))}
          {extraTags > 0 && <span className="blog-tag blog-tag-more">+{extraTags}</span>}
        </div>
      )}

      <div className="blog-card-links">
        <a href={link} target="_blank" rel="noopener noreferrer" className="blog-link">
          Read Article →
        </a>
      </div>
    </article>
  );
}

export default BlogCard;
