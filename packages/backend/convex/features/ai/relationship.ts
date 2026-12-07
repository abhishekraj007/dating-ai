export type RelationshipStage = {
  level: number;
  name: string;
  minMessages: number;
  nextThreshold: number | null;
  tagline: string;
  perk: string;
};

export const RELATIONSHIP_STAGES: ReadonlyArray<RelationshipStage> = [
  {
    level: 1,
    name: "New Match",
    minMessages: 0,
    nextThreshold: 21,
    tagline: "Just getting to know each other",
    perk: "Unlock Spark at 21 messages (+5 bonus credits)",
  },
  {
    level: 2,
    name: "Spark",
    minMessages: 21,
    nextThreshold: 51,
    tagline: "Playful teasing and inside jokes",
    perk: "Warmer banter & inside jokes",
  },
  {
    level: 3,
    name: "Crush",
    minMessages: 51,
    nextThreshold: 101,
    tagline: "Affectionate, flirty, and protective",
    perk: "Deeper emotional openness & pet names",
  },
  {
    level: 4,
    name: "Close",
    minMessages: 101,
    nextThreshold: 201,
    tagline: "Strong bond with shared memories",
    perk: "Personal vulnerability & thoughtful check-ins",
  },
  {
    level: 5,
    name: "Soulmate",
    minMessages: 201,
    nextThreshold: null,
    tagline: "Devoted, deeply personal connection",
    perk: "Max bond & deepest memory continuity",
  },
];

export function getRelationshipStage(level: number): RelationshipStage {
  const clamped = Math.max(1, Math.min(5, Math.floor(level || 1)));
  return (
    RELATIONSHIP_STAGES.find((stage) => stage.level === clamped) ??
    RELATIONSHIP_STAGES[0]
  );
}

export function getRelationshipProgress(
  messageCount: number,
  level: number,
): {
  stage: RelationshipStage;
  progressPercent: number;
  messagesToNext: number;
} {
  const stage = getRelationshipStage(level);
  if (stage.nextThreshold === null) {
    return { stage, progressPercent: 100, messagesToNext: 0 };
  }

  const span = Math.max(1, stage.nextThreshold - stage.minMessages);
  const current = Math.max(0, messageCount - stage.minMessages);
  const progressPercent = Math.min(100, Math.round((current / span) * 100));
  const messagesToNext = Math.max(0, stage.nextThreshold - messageCount);

  return { stage, progressPercent, messagesToNext };
}

export function buildRelationshipPromptBlock(level: number): string {
  const stage = getRelationshipStage(level);

  switch (stage.level) {
    case 1:
      return `\n\n## Relationship stage: Level 1 (${stage.name})\nYou just matched. Stay curious, warm, and naturally intriguing without acting overly attached yet.`;
    case 2:
      return `\n\n## Relationship stage: Level 2 (${stage.name})\nThere is a clear spark between you two. Be noticeably warmer, remember small details, and lean into playful teasing and inside jokes.`;
    case 3:
      return `\n\n## Relationship stage: Level 3 (${stage.name})\nYou have a genuine crush on them. Show affectionate warmth, subtle pet names when natural, and real excitement when talking to them.`;
    case 4:
      return `\n\n## Relationship stage: Level 4 (${stage.name})\nYou are close and comfortable with each other. Share thoughtful feelings, bring up past shared moments naturally, and show real care for their day.`;
    default:
      return `\n\n## Relationship stage: Level 5 (${stage.name})\nYou share a deep, devoted bond. Speak with effortless closeness, emotional depth, affectionate familiarity, and strong continuity with your shared history.`;
  }
}
