/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eef9ff', 100: '#d9f1ff', 200: '#bce8ff', 300: '#8edcff',
          400: '#59c8ff', 500: '#33adff', 600: '#1b8df5', 700: '#1272e0',
          800: '#155bb8', 900: '#164d92', 950: '#0e2c57',
        },
        accent: {
          50: '#fff8eb', 100: '#ffe8c6', 200: '#ffce88', 300: '#ffae40',
          400: '#ff9212', 500: '#f97307', 600: '#dd5402', 700: '#b73a05',
          800: '#942e0c', 900: '#79270e', 950: '#451103',
        },
        success: { 500: '#16a34a', 600: '#15803d', 50: '#f0fdf4' },
        warning: { 500: '#f59e0b', 600: '#d97706', 50: '#fffbeb' },
        error: { 500: '#dc2626', 600: '#b91c1c', 50: '#fef2f2' },
        ink: { 50: '#f7f8fa', 100: '#eef0f4', 200: '#dde1e9', 300: '#c2c8d4',
               400: '#98a1b3', 500: '#6b7488', 600: '#4d5566', 700: '#3a4150',
               800: '#232833', 900: '#161a21', 950: '#0c0f14' },
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Sora"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.25rem' },
      boxShadow: {
        soft: '0 1px 2px rgba(16,26,41,0.04), 0 4px 12px rgba(16,26,41,0.06)',
        card: '0 2px 6px rgba(16,26,41,0.05), 0 12px 28px rgba(16,26,41,0.08)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(8px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-up': 'fade-up 0.4s ease-out both',
        'fade-in': 'fade-in 0.3s ease-out both',
      },
    },
  },
  plugins: [],
};
