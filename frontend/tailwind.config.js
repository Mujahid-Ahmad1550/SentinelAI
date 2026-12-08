/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        navy: '#10243A', sidebar: '#071D33',
        brand: { DEFAULT: '#2563EB', 2: '#3B82F6', sky: '#38BDF8' },
        app: '#F4F7FB', line: '#E2E8F0',
        ink: '#172033', muted: '#64748B',
        critical: '#DC2626', warn: '#F59E0B', ok: '#16A34A',
      },
      boxShadow: { card: '0 1px 2px rgba(16,36,58,.04), 0 4px 16px rgba(16,36,58,.06)' },
    },
  },
  plugins: [],
}
