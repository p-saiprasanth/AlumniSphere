/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'system-ui', 'sans-serif'],
        mono: ['Source Code Pro', 'ui-monospace', 'monospace'],
      },
      colors: {
        // Core Stitch Design System tokens
        ivory: '#F7F5F0',
        beige: '#EAE3D8',
        charcoal: '#292B28',
        sage: {
          DEFAULT: '#788875',
          dark: '#51604F',
          light: '#D6E7D1',
          ink: '#263425',
        },
        terracotta: {
          DEFAULT: '#B86B52',
          dark: '#904B34',
          light: '#FFEDE8',
          ink: '#561F0C',
        },
        surface: {
          DEFAULT: '#F7F5F0',
          low: '#F2EFE9',
          container: '#EAE3D8',
          high: '#E2DBD0',
          highest: '#D8D0C4',
          card: '#FFFFFF',
        },
        outline: {
          DEFAULT: '#747671',
          variant: '#D5CFC4',
        },
        'on-surface': {
          DEFAULT: '#292B28',
          variant: '#575955',
        },
        status: {
          success: '#3C5A3E',
          'success-bg': '#E4F0E3',
          warning: '#8C5A2B',
          'warning-bg': '#F6ECE2',
          error: '#BA1A1A',
          'error-bg': '#FFDAD6',
          'error-ink': '#93000A',
        },
        // Mapped semantic scales so existing pages remain consistent during phased redesign
        primary: {
          50: '#F2F6F1',
          100: '#D6E7D1',
          200: '#C0D4BA',
          300: '#A1B89C',
          400: '#788875',
          500: '#51604F',
          600: '#455243',
          700: '#374236',
          800: '#2A3329',
          900: '#263425',
          950: '#1A2319',
        },
        accent: {
          50: '#FFF5F2',
          100: '#FFEDE8',
          200: '#F6D3C7',
          300: '#E5AE9A',
          400: '#CE8A72',
          500: '#B86B52',
          600: '#904B34',
          700: '#763B27',
          800: '#5E2D1D',
          900: '#561F0C',
          950: '#3A1306',
        },
        dark: {
          50: '#F7F5F0',
          100: '#F2EFE9',
          200: '#EAE3D8',
          300: '#D5CFC4',
          400: '#747671',
          500: '#575955',
          600: '#454743',
          700: '#383A36',
          800: '#2F312E',
          900: '#292B28',
          950: '#1F211E',
        },
      },
      backgroundImage: {
        // Flat sage surfaces replacing legacy purple/pink/indigo gradients
        'gradient-primary': 'linear-gradient(135deg, #51604F, #51604F)',
        'gradient-dark': 'linear-gradient(135deg, #292B28, #383A36)',
        'gradient-card': 'linear-gradient(135deg, #FFFFFF, #F7F5F0)',
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '12px',
        lg: '12px',
        xl: '12px',
        '2xl': '12px',
      },
      boxShadow: {
        glass: 'none',
        'glass-lg': '0 1px 3px rgba(41, 43, 40, 0.08)',
        glow: 'none',
        'glow-lg': 'none',
      },
      animation: {
        shimmer: 'shimmer 1.8s linear infinite',
        'fade-in': 'fadeIn 0.2s cubic-bezier(0.2, 0, 0, 1)',
        'slide-up': 'slideUp 0.2s cubic-bezier(0.2, 0, 0, 1)',
        'slide-down': 'slideDown 0.15s cubic-bezier(0.2, 0, 0, 1)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(6px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-4px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
    },
  },
  plugins: [],
};
