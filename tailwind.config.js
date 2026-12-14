/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        metal: "#2E3338",
        metal2: "#3A4148",
        bronce: "#C9A227",
        bronced: "#9A7B14",
        fondo: "#F4F1EA",
        papel: "#FFFDF7",
        gris: "#7A8288",
        linea: "#DDD6C6",
        verde: "#1F6F5C",
        verdebg: "#E2F0EA",
        rojo: "#B23A2E",
        rojobg: "#F9E6E2",
        ambar: "#9A6B00",
        ambarbg: "#FBF0D2",
        azul: "#31597A",
        azulbg: "#E3ECF4",
        texto: "#26292D",
      },
      fontFamily: {
        cond: ['"Barlow Condensed"', '"Source Sans 3"', "sans-serif"],
        sans: ['"Source Sans 3"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
