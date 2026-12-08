/** Shared design tokens for store + admin. */
module.exports = {
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        ink: { DEFAULT: '#14162B', soft: '#2A2E4A', muted: '#5B6178' },
        paper: { DEFAULT: '#F7F8FC', card: '#FFFFFF', line: '#E3E6F0' },
        // Dark mode: warm charcoal (not navy), easy on the eyes at night
        night: { DEFAULT: '#141518', card: '#1D1E23', line: '#2E3038', soft: '#25272D' },
        cobalt: { 50: '#EEF2FF', 100: '#DCE4FF', 400: '#5C7DFF', 500: '#2F5BFF', 600: '#1F45E0', 700: '#1834B0' },
        tag: { DEFAULT: '#FFC83D', deep: '#E0A400' },
        mint: { DEFAULT: '#12B886', soft: '#E3F8F0' },
        amber: { DEFAULT: '#F59F00', soft: '#FFF4DB' },
        rose: { DEFAULT: '#E03131', soft: '#FFE9E9' },
        emerald: { 50: '#E7F8F1', 500: '#0E9F6E', 600: '#0B845B', 700: '#086647' },
      },
      borderRadius: { card: '14px', field: '10px' },
      boxShadow: { float: '0 18px 50px -12px rgba(20,22,43,.28)', pop: '0 8px 24px -8px rgba(20,22,43,.25)' },
      keyframes: {
        glow: { '0%,100%': { boxShadow: '0 0 0 2px #2F5BFF, 0 0 18px 2px rgba(47,91,255,.45)' }, '50%': { boxShadow: '0 0 0 3px #FFC83D, 0 0 26px 6px rgba(255,200,61,.55)' } },
        rise: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        slideIn: { from: { transform: 'translateX(24px)', opacity: 0 }, to: { transform: 'none', opacity: 1 } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
      },
      animation: { glow: 'glow 1.2s ease-in-out infinite', rise: 'rise .25s ease-out both', 'slide-in': 'slideIn .22s ease-out both', fade: 'fade .5s ease-out both', marquee: 'marquee 40s linear infinite' },
    },
  },
  plugins: [],
};
