import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        charcoal: '#292522',
        'dark-brown': '#514238',
        gold: {
          DEFAULT: '#C4A16A',
          light: '#D6B98C',
          dark: '#A4824E',
        },
        ivory: '#F6F2EB',
        cream: '#E8DFD1',
        'muted-gray': '#8D8983',
        border: '#E8DFD1',
        background: '#F6F2EB',
        foreground: '#292522',
        primary: {
          DEFAULT: '#C4A16A',
          foreground: '#FFFFFF',
        },
        secondary: {
          DEFAULT: '#514238',
          foreground: '#FFFFFF',
        },
        muted: {
          DEFAULT: '#E8DFD1',
          foreground: '#8D8983',
        },
        card: {
          DEFAULT: '#FFFFFF',
          foreground: '#292522',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Montserrat', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        luxury: '0 10px 40px -15px rgba(41, 37, 34, 0.12)',
        subtle: '0 2px 12px -4px rgba(41, 37, 34, 0.08)',
      },
    },
  },
  plugins: [],
};

export default config;
