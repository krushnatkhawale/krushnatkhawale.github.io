import React from 'react';
import { NavLink } from 'react-router-dom';
import { FaChevronDown } from 'react-icons/fa';

const THEMES = [
  { value: 'paper', label: 'Paper' },
  { value: 'obsidian', label: 'Obsidian' },
  { value: 'aurora', label: 'Aurora' },
  { value: 'grove', label: 'Grove' },
  { value: 'ember', label: 'Ember' },
];

function Header({ theme, changeTheme }) {
  return (
    <header className="App-header">
      <NavLink to="/" className="brand-mark" aria-label="Krushnat Khawale home">
        <span className="brand-monogram">K<span>.</span></span>
        <span className="brand-caption">KRUSHNAT KHAWALE</span>
      </NavLink>

      <nav className="main-nav" aria-label="Main navigation">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/projects">Projects</NavLink>
        <NavLink to="/blogs">Blogs</NavLink>
        <NavLink to="/contact">Contact</NavLink>
        <NavLink to="/about">About</NavLink>
      </nav>

      <label className="theme-picker">
        <span className="theme-picker-label">Appearance</span>
        <span className="theme-picker-control">
          <select
            aria-label="Choose appearance theme"
            value={theme}
            onChange={(event) => changeTheme(event.target.value)}
          >
            {THEMES.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <FaChevronDown aria-hidden="true" />
        </span>
      </label>
    </header>
  );
}

export default Header;
