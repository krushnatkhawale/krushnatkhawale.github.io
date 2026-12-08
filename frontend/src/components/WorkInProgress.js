import React from 'react';
import '../styles/WorkInProgress.css';

const WorkInProgress = () => {
  return (
    <section className="work-in-progress">
      <div className="work-in-progress-card">
        <span className="work-in-progress-icon" role="img" aria-label="Under Construction">🚧</span>
        <p className="eyebrow">A little more time</p>
        <h1>Work in Progress</h1>
        <p className="work-in-progress-copy">
        This section is currently under construction. I'm diligently working to bring you exciting new content and features.
        Please check back soon for updates or reach out to me at{' '}
          <a href="mailto:krushnatkhawale@gmail.com">krushnatkhawale@gmail.com</a> if you have any questions or suggestions in the meantime!
        </p>
        <p className="work-in-progress-thanks">Thank you for your patience and understanding.</p>
      </div>
    </section>
  );
};

export default WorkInProgress;