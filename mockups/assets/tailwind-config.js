// Tailwind CDN 설정 v2. <script src="https://cdn.tailwindcss.com"></script> 다음에 넣는다.
tailwind.config = {
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#0E1A2B", 2: "#182A42" }, bg: "#E8EDF3", ink: "#111A26", muted: "#46546A", line: "#C5D0DC",
        lime: { DEFAULT: "#00E676", ink: "#007A3D" }, sky: "#18B8E8", warn: "#E5484D",
      },
      fontFamily: { num: ['"Chakra Petch"', "sans-serif"] },
      maxWidth: { page: "1240px" },
    },
  },
};
