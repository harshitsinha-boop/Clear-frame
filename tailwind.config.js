/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        signal: "#E5262B",
        stamp: {
          green: "#16803C",
          blue: "#1D4ED8",
          amber: "#A86A00",
          grey: "#6B7280",
        },
      },
      fontFamily: {
        archivo: ['"Archivo"', "sans-serif"],
        inter: ['"Inter"', "sans-serif"],
      },
    },
  },
  plugins: [],
};
