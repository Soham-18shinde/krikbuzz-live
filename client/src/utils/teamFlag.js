const TEAM_FLAGS = [
  { names: ["india"], flag: "🇮🇳" },
  { names: ["australia"], flag: "🇦🇺" },
  { names: ["england"], flag: "🏴" },
  { names: ["pakistan"], flag: "🇵🇰" },
  { names: ["new zealand"], flag: "🇳🇿" },
  { names: ["south africa"], flag: "🇿🇦" },
  { names: ["sri lanka"], flag: "🇱🇰" },
  { names: ["bangladesh"], flag: "🇧🇩" },
  { names: ["afghanistan"], flag: "🇦🇫" },
  { names: ["ireland"], flag: "🇮🇪" },
  { names: ["zimbabwe"], flag: "🇿🇼" },
  { names: ["west indies"], flag: "🏏" },
  { names: ["scotland"], flag: "🏴" },
  { names: ["netherlands"], flag: "🇳🇱" },
  { names: ["usa", "united states"], flag: "🇺🇸" },
  { names: ["nepal"], flag: "🇳🇵" },
  { names: ["uae", "united arab emirates"], flag: "🇦🇪" },
];

export function getTeamFlag(teamName = "") {
  const normalized = teamName.toLowerCase().trim();

  return (
    TEAM_FLAGS.find(({ names }) =>
      names.some((name) => normalized.includes(name))
    )?.flag || "🏏"
  );
}