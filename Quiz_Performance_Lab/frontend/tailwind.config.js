/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        arena: {
          bg: '#090B18',
          surface: '#10142A',
          card: '#141935',
          purple: '#8B5CF6',
          violet: '#A855F7',
          cyan: '#00F5FF',
          magenta: '#EC4899',
          emerald: '#10B981',
          amber: '#F59E0B',
          crimson: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        neon: '0 0 25px rgba(0, 245, 255, 0.22)',
        purple: '0 0 28px rgba(139, 92, 246, 0.28)',
      },
    },
  },
  plugins: [],
};
