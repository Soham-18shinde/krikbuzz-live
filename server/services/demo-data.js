import { randomUUID } from "node:crypto";

// Illustrative match selections. These are not official current squads.
const selections = {
  India: [
    ["Rohit Sharma", true, false], ["Shubman Gill"], ["Virat Kohli"],
    ["Rishabh Pant", false, true], ["Hardik Pandya"], ["Ravindra Jadeja"],
    ["Axar Patel"], ["Kuldeep Yadav"], ["Jasprit Bumrah"], ["Mohammed Siraj"],
    ["Arshdeep Singh"], ["Suryakumar Yadav"], ["Rinku Singh"], ["Ishan Kishan"],
  ],
  Australia: [
    ["Travis Head"], ["David Warner"], ["Steve Smith"], ["Glenn Maxwell"],
    ["Marcus Stoinis"], ["Tim David"], ["Matthew Wade", false, true],
    ["Pat Cummins", true, false], ["Mitchell Starc"], ["Adam Zampa"],
    ["Josh Hazlewood"], ["Josh Inglis"], ["Cameron Green"], ["Nathan Ellis"],
  ],
};

export async function ensureDemoData(tx) {
  const existing = await tx.match.findUnique({ where: { id: "demo" }, include: {
    squad: true, innings: { select: { number: true }, orderBy: { number: "desc" }, take: 1 },
  } });
  if (existing) {
    if (existing.squad.filter(p => p.playingXI).length !== 22 ||
        !existing.innings.length || existing.innings.some(i => i.number > 2) ||
        ["India", "Australia"].some(team => existing.squad.filter(p => p.team === team && p.playingXI).length !== 11 ||
          existing.squad.filter(p => p.team === team && p.playingXI && p.bowlingOrder !== null).length < 5)) {
      throw new Error("DEMO_RESET_REQUIRED");
    }
    if (existing.status !== "LIVE") await tx.match.update({ where: { id: "demo" }, data: { status: "LIVE" } });
    return existing;
  }
  const match = await tx.match.create({
    data: { id: "demo", teamA: "India", teamB: "Australia", status: "LIVE",
      innings: { create: { number: 1, battingTeam: "India", bowlingTeam: "Australia" } } },
  });
  for (const [team, players] of Object.entries(selections)) {
    for (const [index, [name, captain = false, keeper = false]] of players.entries()) {
      const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      await tx.player.upsert({ where: { id }, create: { id, name }, update: {} });
      await tx.matchPlayer.create({ data: {
        matchId: match.id, playerId: id, team, playingXI: index < 11,
        battingOrder: index < 11 ? index + 1 : null,
        bowlingOrder: (team === "India" ? [4, 7, 8, 9, 10] : [3, 7, 8, 9, 10]).includes(index)
          ? (team === "India" ? [4, 7, 8, 9, 10] : [3, 7, 8, 9, 10]).indexOf(index) + 1 : null,
        captain, keeper,
      } });
    }
  }
  return match;
}

export async function archiveAndResetDemo(tx) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('demo')::bigint)::text`;
  const existing = await tx.match.findUnique({ where: { id: "demo" } });
  let archivedId = null;
  if (existing) {
    archivedId = `demo-archive-${randomUUID()}`;
    // Foreign keys cascade the ID update, preserving deliveries and user activity.
    await tx.match.update({ where: { id: "demo" }, data: { id: archivedId, status: "COMPLETED" } });
  }
  await ensureDemoData(tx);
  return archivedId;
}
