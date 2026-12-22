import React, { useEffect, useRef, useState } from 'react';
import {
  FaBriefcase,
  FaCode,
  FaEnvelope,
  FaGraduationCap,
  FaMapMarkerAlt,
  FaGithub,
  FaLinkedinIn,
  FaExternalLinkAlt,
  FaTimes,
} from 'react-icons/fa';
import '../styles/About.css';
import experiencesData from '../data/experience.json';
import educationData from '../data/education.json';

const skills = [
  {
    category: 'Backend engineering',
    items: [
      'Java',
      'Spring Boot',
      'Microservices',
      'Spring Batch',
      'Spring Integration',
      'Hibernate/JPA',
      'Gradle Plugin Development',
      'Batch Processing',
    ],
  },
  {
    category: 'AI & GenAI',
    items: [
      'Spring AI',
      'RAG',
      'OpenAI',
      'Ollama',
      'Embeddings',
      'Vector DB (PGVector)',
      'Prompt Engineering',
    ],
  },
  {
    category: 'Data & messaging',
    items: ['PostgreSQL', 'GemFire', 'ETL', 'RabbitMQ', 'Kafka'],
  },
  {
    category: 'Platform & delivery',
    items: [
      'Azure',
      'OpenShift',
      'PCF',
      'Docker',
      'Linux',
      'Jenkins',
      'GitHub Actions',
      'Stonebranch',
      'Ansible',
      'Gradle',
      'Git',
      'GitHub',
    ],
  },
  {
    category: 'Frontend',
    items: ['React', 'JavaScript', 'HTML', 'CSS'],
  },
  {
    category: 'Engineering practice',
    items: ['Test-driven development', 'Clean code', 'CI/CD', 'Observability'],
  },
];

const wakaCharts = [
  {
    title: 'Languages',
    description: 'Languages recorded by WakaTime',
    id: 'c8be49d6-3e08-4539-8fec-859e3d54cb1f',
  },
  {
    title: 'Work patterns',
    description: 'Coding activity by category',
    id: '646d3219-e613-451d-8a58-8c663cd83e22',
  },
  {
    title: 'Activity history',
    description: 'Long-term tracked activity',
    id: 'e84f13f2-3ffb-4bbf-968f-681d7a88aaee',
  },
  {
    title: 'Tools & environment',
    description: 'Operating systems used',
    id: 'ff94424b-a99f-4ac2-93f4-c23864b51ddb',
  },
];

function About({ isDarkMode }) {
  const currentRole = experiencesData[0];
  const [activeChart, setActiveChart] = useState(null);
  const chartTriggerRef = useRef(null);
  const chartCloseRef = useRef(null);

  useEffect(() => {
    if (!activeChart) {
      chartTriggerRef.current?.focus();
      return undefined;
    }

    chartCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setActiveChart(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [activeChart]);

  return (
    <section
      id="about"
      className={`about-section ${isDarkMode ? 'dark-mode' : 'light-mode'}`}
      aria-labelledby="about-title"
    >
      <div className="about-dashboard">
        <header className="dashboard-hero">
          <div className="dashboard-identity">
            <img
              className="dashboard-avatar"
              src={`${process.env.PUBLIC_URL}/images/my-profile-photo.jpg`}
              alt="Krushnat Khawale"
            />
            <div>
              <p className="dashboard-eyebrow">ABOUT / ENGINEERING PROFILE</p>
              <h1 id="about-title">Krushnat Khawale</h1>
              <p className="dashboard-role">Java Backend Developer | Spring AI | Developer Tools | Building RAG &amp; Blogging Automation</p>
              <p className="dashboard-location"><FaMapMarkerAlt aria-hidden="true" /> Pune, India</p>
            </div>
          </div>
          <div className="dashboard-actions" aria-label="Profile links">
            <a href="mailto:krushnatkhawale@gmail.com"><FaEnvelope aria-hidden="true" /> Email</a>
            <a href="https://www.linkedin.com/in/krushnatkhavale/" target="_blank" rel="noopener noreferrer">
              <FaLinkedinIn aria-hidden="true" /> LinkedIn
            </a>
            <a href="https://github.com/krushnatkhawale" target="_blank" rel="noopener noreferrer">
              <FaGithub aria-hidden="true" /> GitHub
            </a>
          </div>
        </header>

        <div className="dashboard-snapshot" aria-label="Career snapshot">
          <article className="snapshot-card">
            <span className="snapshot-icon"><FaBriefcase aria-hidden="true" /></span>
            <div>
              <span className="snapshot-label">CURRENT ROLE</span>
              <strong>{currentRole.title}</strong>
              <span>{currentRole.company} · {currentRole.time}</span>
            </div>
          </article>
          <article className="snapshot-card">
            <span className="snapshot-icon"><FaCode aria-hidden="true" /></span>
            <div>
              <span className="snapshot-label">ENGINEERING FOCUS</span>
              <strong>Backend & data platforms</strong>
              <span>Services · Batch · Messaging</span>
            </div>
          </article>
          <article className="snapshot-card">
            <span className="snapshot-icon"><FaGraduationCap aria-hidden="true" /></span>
            <div>
              <span className="snapshot-label">EDUCATION</span>
              <strong>{educationData[0].title}</strong>
              <span>{educationData[0].field}</span>
            </div>
          </article>
        </div>

        <div className="dashboard-columns">
          <div className="dashboard-main-column">
            <section className="dashboard-panel" aria-labelledby="experience-title">
              <div className="panel-heading">
                <div>
                  <p className="dashboard-eyebrow">CAREER</p>
                  <h2 id="experience-title">Experience</h2>
                </div>
                <span className="panel-count">{experiencesData.length} roles</span>
              </div>
              <div className="career-timeline">
                {experiencesData.map((experience) => (
                  <article className="career-entry" key={experience.id}>
                    <span className="timeline-marker" aria-hidden="true" />
                    <div className="career-entry-content">
                      <div className="career-entry-heading">
                        <div>
                          <h3>{experience.title}</h3>
                          <a
                            className="career-company"
                            href={experience.link}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {experience.company} <FaExternalLinkAlt aria-hidden="true" />
                          </a>
                        </div>
                        <span className="career-dates">{experience.time}</span>
                      </div>
                      <p>{experience.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            <section className="dashboard-panel" aria-labelledby="skills-title">
              <div className="panel-heading">
                <div>
                  <p className="dashboard-eyebrow">TOOLKIT</p>
                  <h2 id="skills-title">Technical strengths</h2>
                </div>
              </div>
              <div className="strengths-grid">
                {skills.map(({ category, items }) => (
                  <article className="strength-group" key={category}>
                    <h3>{category}</h3>
                    <ul>
                      {items.map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </article>
                ))}
              </div>
            </section>

            <section className="dashboard-panel education-panel" aria-labelledby="education-title">
              <div className="panel-heading">
                <div>
                  <p className="dashboard-eyebrow">ACADEMICS</p>
                  <h2 id="education-title">Education</h2>
                </div>
              </div>
              <div className="education-list">
                {educationData.map((education) => (
                  <article className="education-entry" key={education.id}>
                    <span className="education-icon"><FaGraduationCap aria-hidden="true" /></span>
                    <div>
                      <h3>{education.title}</h3>
                      <p>{education.field}</p>
                      <span>{education.description}</span>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </div>

          <aside className="dashboard-side-column">
            <section className="dashboard-panel coding-panel" aria-labelledby="coding-title">
              <div className="panel-heading">
                <div>
                  <p className="dashboard-eyebrow">PUBLIC ACTIVITY</p>
                  <h2 id="coding-title">Coding telemetry</h2>
                </div>
                <a
                  className="wakatime-link"
                  href="https://wakatime.com/@krushnatkhawale"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open WakaTime profile"
                >
                  WakaTime <FaExternalLinkAlt aria-hidden="true" />
                </a>
              </div>
              <p className="coding-note">
                Editor activity shared publicly via WakaTime. These charts reflect tracked coding time,
                not project impact or total working hours.
              </p>
              <div className="telemetry-grid">
                {wakaCharts.map(({ title, description, id }) => (
                  <figure className="telemetry-card" key={id}>
                    <figcaption>
                      <strong>{title}</strong>
                      <span>{description}</span>
                    </figcaption>
                    <button
                      className="telemetry-chart-button"
                      type="button"
                      aria-label={`Enlarge ${title} WakaTime chart`}
                      onClick={(event) => {
                        chartTriggerRef.current = event.currentTarget;
                        setActiveChart({ title, description, id });
                      }}
                    >
                      <img
                        src={`https://wakatime.com/share/@krushnatkhawale/${id}.svg`}
                        alt={`${title}: ${description}, WakaTime chart`}
                        loading="lazy"
                      />
                      <span className="chart-zoom-hint">Click to enlarge</span>
                    </button>
                  </figure>
                ))}
              </div>
            </section>
          </aside>
        </div>
      </div>
      {activeChart && (
        <div className="chart-lightbox">
          <button
            className="chart-lightbox-backdrop"
            type="button"
            aria-label="Close chart preview"
            onClick={() => setActiveChart(null)}
          />
          <section
            className="chart-lightbox-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="chart-lightbox-title"
          >
            <header className="chart-lightbox-header">
              <div>
                <h2 id="chart-lightbox-title">{activeChart.title}</h2>
                <p>{activeChart.description} · WakaTime</p>
              </div>
              <button
                ref={chartCloseRef}
                className="chart-lightbox-close"
                type="button"
                aria-label="Close chart preview"
                onClick={() => setActiveChart(null)}
              >
                <FaTimes aria-hidden="true" />
              </button>
            </header>
            <img
              className="chart-lightbox-image"
              src={`https://wakatime.com/share/@krushnatkhawale/${activeChart.id}.svg`}
              alt={`${activeChart.title}: ${activeChart.description}, enlarged WakaTime chart`}
            />
          </section>
        </div>
      )}
    </section>
  );
}

export default About;
