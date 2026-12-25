export * from "domutils-upstream";
// domutils 4 dropped this re-export, but css-select and cheerio-select still call it.
export { isTag } from "domhandler";
