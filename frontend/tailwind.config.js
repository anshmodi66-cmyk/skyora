/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        aocc: {
          darkest: '#070C15',
          bg: '#0B1120',
          card: '#111827',
          panel: '#1E293B',
          border: '#334155',
          cyan: '#06B6D4',
          amber: '#F59E0B',
          emerald: '#10B981',
          rose: '#F43F5E',
          purple: '#8B5CF6'
        }
      }
    },
  },
  plugins: [],
}
