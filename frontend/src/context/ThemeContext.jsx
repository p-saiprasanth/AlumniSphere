import { useState, useEffect } from 'react';
import { ThemeContext } from './contexts';

/**
 * Kept compatible with existing imports. Defaults strictly to the Stitch warm-ivory light theme.
 */
export const ThemeProvider = ({ children }) => {
  const [darkMode, setDarkMode] = useState(false);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try {
      localStorage.setItem('darkMode', 'false');
    } catch {
      // Ignore storage access errors
    }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode(false);

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
};
