/**
 * Tailwind config for the admin dashboard only (shadcn/ui tokens).
 * Kept apart from tailwind.config.js, which is scoped to the incident page.
 * Every utility is scoped under #admin-root so it cannot leak into other pages.
 * @type {import('tailwindcss').Config}
 */
module.exports = {
  darkMode: ['class'],
  content: [
    './src/pages/admin/**/*.{js,ts,jsx,tsx}',
    './src/pages/dash/**/*.{js,ts,jsx,tsx}',
    './src/Components/admin/**/*.{js,ts,jsx,tsx}',
  ],
  corePlugins: {
    // Base reset lives in src/styles/admin.css, scoped to #admin-root.
    preflight: false,
  },
  important: '#admin-root',
  theme: {
    container: {center: true, padding: '1.5rem', screens: {'2xl': '1400px'}},
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        heading: 'hsl(var(--heading))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
          strong: 'hsl(var(--primary-strong))',
          soft: 'hsl(var(--primary-soft))',
          end: 'hsl(var(--primary-end))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
          soft: 'hsl(var(--destructive-soft))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
          soft: 'hsl(var(--warning-soft))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
          soft: 'hsl(var(--success-soft))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [],
};
