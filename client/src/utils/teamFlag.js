import { createElement } from "react";
import india from "../assets/india.svg";
import australia from "../assets/australia.svg";
import sriLanka from "../assets/sri-lanka.svg";

const flags = { india, australia, "sri lanka": sriLanka };
const colors = {
  ireland: ["#169b62", "#fff", "#ff883e"], netherlands: ["#ae1c28", "#fff", "#21468b"],
  pakistan: null, bangladesh: null, england: null, scotland: null,
};
function localFlag(name) {
  let shape;
  if (name === "ireland") shape = colors[name].map((c, i) => `<path fill="${c}" d="M${i * 20} 0h20v40h-20z"/>`).join("");
  else if (name === "netherlands") shape = colors[name].map((c, i) => `<rect y="${i * 40 / 3}" width="60" height="14" fill="${c}"/>`).join("");
  else if (name === "england") shape = '<path fill="white" d="M0 0h60v40H0z"/><path stroke="#ce1124" stroke-width="7" d="M30 0v40M0 20h60"/>';
  else if (name === "scotland") shape = '<path fill="#0065bd" d="M0 0h60v40H0z"/><path stroke="white" stroke-width="7" d="M0 0l60 40M60 0L0 40"/>';
  else if (name === "bangladesh") shape = '<path fill="#006a4e" d="M0 0h60v40H0z"/><circle fill="#f42a41" cx="27" cy="20" r="12"/>';
  else if (name === "pakistan") shape = '<path fill="#01411c" d="M0 0h60v40H0z"/><path fill="white" d="M0 0h15v40H0z"/><circle fill="white" cx="37" cy="20" r="12"/><circle fill="#01411c" cx="41" cy="16" r="11"/><path fill="white" d="m44 8 2 5 5 1-4 3 1 5-4-3-4 2 2-5-3-3 5 1z"/>';
  else if (name === "new zealand") shape = '<path fill="#012169" d="M0 0h60v40H0z"/><path stroke="white" stroke-width="6" d="M0 0l30 20M30 0L0 20"/><path stroke="#c8102e" stroke-width="2" d="M0 0l30 20M30 0L0 20"/><path stroke="white" stroke-width="8" d="M15 0v20M0 10h30"/><path stroke="#c8102e" stroke-width="4" d="M15 0v20M0 10h30"/><g fill="#cc142b" stroke="white"><path d="m44 4 2 4 4 1-3 3 1 4-4-2-4 2 1-4-3-3 4-1z"/><circle cx="39" cy="22" r="3"/><circle cx="52" cy="18" r="3"/><circle cx="46" cy="32" r="3"/></g>';
  else if (name === "south africa") shape = '<path fill="#de3831" d="M0 0h60v20H0z"/><path fill="#002395" d="M0 20h60v20H0z"/><path fill="none" stroke="white" stroke-width="15" d="M0 0l25 20h35M0 40l25-20"/><path fill="none" stroke="#007a4d" stroke-width="9" d="M0 0l25 20h35M0 40l25-20"/><path fill="#ffb612" d="M0 3l23 17L0 37z"/><path fill="black" d="M0 8l16 12L0 32z"/>';
  else if (name === "uae" || name === "united arab emirates") shape = '<path fill="#00732f" d="M0 0h60v13.4H0z"/><path fill="white" d="M0 13.3h60v13.4H0z"/><path d="M0 26.6h60V40H0z"/><path fill="#f00" d="M0 0h15v40H0z"/>';
  else if (name === "usa" || name === "united states") shape = Array.from({ length: 13 }, (_, i) => `<rect y="${i * 40 / 13}" width="60" height="3.1" fill="${i % 2 ? "white" : "#b22234"}"/>`).join("") + '<path fill="#3c3b6e" d="M0 0h26v22H0z"/>' + Array.from({ length: 50 }, (_, i) => `<circle fill="white" cx="${2.5 + i % 10 * 2.3}" cy="${2.2 + Math.floor(i / 10) * 4.3}" r=".65"/>`).join("");
  else if (name === "nepal") shape = '<path fill="#003893" d="M9 0l26 20H22l16 20H9z"/><path fill="#dc143c" d="M11 3l20 15H18l16 20H11z"/><circle fill="white" cx="18" cy="14" r="3"/><circle fill="white" cx="20" cy="30" r="4"/>';
  else if (name === "afghanistan") shape = '<path fill="black" d="M0 0h20v40H0z"/><path fill="#d32030" d="M20 0h20v40H20z"/><path fill="#007a36" d="M40 0h20v40H40z"/><g fill="none" stroke="white" stroke-width="1"><circle cx="30" cy="20" r="7"/><path d="M26 24v-7l4-3 4 3v7z"/></g>';
  else if (name === "zimbabwe") shape = ["#006400","#ffd200","#d40000","black","#d40000","#ffd200","#006400"].map((c,i) => `<rect y="${i * 40 / 7}" width="60" height="5.8" fill="${c}"/>`).join("") + '<path fill="black" d="M0 0l25 20L0 40z"/><path fill="white" d="M0 2l22 18L0 38z"/><path fill="#ffd200" d="M5 15l6-3 3 5-3 3 4 6H6l2-6z"/>';
  else return null;
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40">${shape}</svg>`)}`;
}
export function getTeamFlag(teamName = "") {
  const name = String(teamName).toLowerCase().trim();
  const src = flags[name] || localFlag(name);
  return src ? createElement("img", { src, alt: "", className: "team-flag" })
    : createElement("span", { className: "flag-fallback", "aria-hidden": true }, name.slice(0, 2).toUpperCase() || "CR");
}
