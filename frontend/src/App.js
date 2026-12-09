import React, { useState, useEffect } from 'react';
import { HashRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import ReactGA from 'react-ga4';
import './App.css'; // You can create this file for styling
// Import Components
import Header from './components/Header';
import Home from './components/Home';
import Projects from './components/Projects';
import Blogs from './components/Blogs';
import Contact from './components/Contact';
import Footer from './components/Footer';
import About from './components/About';
import Chatbot from './components/Chatbot';
import { chatbotConfig, wakeBackendOnInitialLoad } from './utils/chatbotConfig';
import WorkInProgress from './components/WorkInProgress';
import PageNotFound from './components/PageNotFound';

// Initialize Google Analytics
// Replace 'G-XXXXXXXXXX' with your actual Google Analytics Measurement ID
const MEASUREMENT_ID = 'G-5BJKLL1EXD';
ReactGA.initialize(MEASUREMENT_ID);
// Route titles for analytics and browser tab
const ROUTE_TITLES = {
  '/': 'Krushnat Khavale | Portfolio',
  '/projects': 'Projects | Krushnat Khavale',
  '/blogs': 'Blogs | Krushnat Khavale',
  '/contact': 'Contact | Krushnat Khavale',
  '/about': 'About | Krushnat Khavale',
};

const THEMES = {
  paper: false,
  obsidian: true,
  aurora: true,
  grove: true,
  ember: false,
};

// Component to track page views
function AppContent({ theme, isDarkMode, changeTheme }) {
  const location = useLocation();

  useEffect(() => {
    // Dynamically update document title based on route
    if (ROUTE_TITLES[location.pathname]) {
      document.title = ROUTE_TITLES[location.pathname];
    }

    const fullPath = location.pathname + location.search + location.hash;

    // Track page view in Google Analytics
    ReactGA.send({
      hitType: 'pageview',
      page: fullPath,
      title: document.title
    });
  }, [location]);

  return (
    <>
      <Header theme={theme} changeTheme={changeTheme} />
      <main>
        <Routes>
          <Route path="/" element={<Home isDarkMode={isDarkMode} />} />
          <Route path="/projects" element={<WorkInProgress isDarkMode={isDarkMode} />} />
          <Route path="/blogs" element={<Blogs isDarkMode={isDarkMode} />} />
          <Route path="/contact" element={<Contact isDarkMode={isDarkMode} />} />
          <Route path="/about" element={<About isDarkMode={isDarkMode} />} />
          {/* You can add a 404 Not Found route here if you like */}
          {/* <Route path="*" element={<div>Page Not Found</div>} /> */}
        </Routes>
      </main>
      <Footer />
    </>
  );
}

function App() {
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem('siteTheme');
    if (savedTheme && Object.prototype.hasOwnProperty.call(THEMES, savedTheme)) {
      return savedTheme;
    }
    return localStorage.getItem('darkMode') === 'true' ? 'obsidian' : 'paper';
  });
  const isDarkMode = THEMES[theme];

  useEffect(() => {
    wakeBackendOnInitialLoad();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (isDarkMode) {
      document.body.classList.add('dark-mode');
    } else {
      document.body.classList.remove('dark-mode');
    }
    localStorage.setItem('siteTheme', theme);
    localStorage.setItem('darkMode', String(isDarkMode));
  }, [theme, isDarkMode]);

  return (
    <Router>
      <div className="App">
        <AppContent
          theme={theme}
          isDarkMode={isDarkMode}
          changeTheme={setTheme}
        />
        {chatbotConfig.enabled && <Chatbot isDarkMode={isDarkMode} />}
      </div>
    </Router>
  );
}

export default App;
