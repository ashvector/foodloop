/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          900: "#0F2F24",
          800: "#143D2F",
          700: "#1B4F3D",
          600: "#24664F",
          100: "#E3EFEA",
          50: "#F2F7F5",
        },
        cream: {
          50: "#FCFBF8",
          100: "#F6F3EC",
          200: "#EAE4D8",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
      },
    },
  },
  plugins: [],
};
