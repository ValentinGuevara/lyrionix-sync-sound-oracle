import { generateSW } from "workbox-build";

generateSW({
  globDirectory: "dist",
  globPatterns: ["**/*.{js,css,html,svg,png,json,mp3,opus}"],
  swDest: "dist/sw.js",
  clientsClaim: true,
  skipWaiting: true,
}).then(({ count, size }) => {
  console.log(`SW généré : ${count} fichiers, ${size} bytes mis en cache`);
});