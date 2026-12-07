import { useState } from "react";
import { Pressable, View } from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  Spinner,
  useThemeColor,
} from "heroui-native";
import {
  ArrowLeft,
  Check,
  Coins,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  Lock,
  Search,
  Sparkles,
  X,
  Zap,
} from "lucide-react-native";
import { CustomBottomSheet } from "@/components/bottom-sheet";
import { Text } from "@/components/ui/text";
import type { MiniGameType } from "@/hooks/dating/useEngagement";
import { useTranslation } from "@/hooks/use-translation";

export interface MiniGameCatalogEntry {
  id: MiniGameType;
  title: string;
  subtitle: string;
  creditCost: number;
  bondXp: number;
  badge: string;
  isProHighlight: boolean;
}

interface WouldYouRatherRound {
  prompt: string;
  optionA: string;
  optionB: string;
  companionPick: "A" | "B";
  companionReason: string;
}

interface TwoTruthsData {
  statements: Array<{ text: string; isLie: boolean }>;
  confession: string;
}

interface TruthOrDareData {
  choice: "truth" | "dare";
  vibe: "sweet" | "playful" | "deep";
  prompt: string;
  companionNote: string;
}

interface VibeCheckQuestion {
  prompt: string;
  optionA: string;
  optionB: string;
  companionPick: "A" | "B";
}

type ActiveGameState =
  | {
      gameType: "would_you_rather";
      rounds: WouldYouRatherRound[];
      index: number;
      picked: ("A" | "B" | null)[];
    }
  | {
      gameType: "two_truths";
      data: TwoTruthsData;
      guessedIndex: number | null;
    }
  | {
      gameType: "truth_or_dare";
      vibe: "sweet" | "playful" | "deep";
      data: TruthOrDareData | null;
    }
  | {
      gameType: "vibe_check";
      questions: VibeCheckQuestion[];
      index: number;
      matches: number;
      done: boolean;
    };

interface MiniGamesSheetProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
  isPremium: boolean;
  credits: number;
  freeGamesRemainingToday: number;
  games: ReadonlyArray<MiniGameCatalogEntry>;
  isStartingGame: boolean;
  onStartGame: (args: {
    gameType: MiniGameType;
    truthOrDareChoice?: "truth" | "dare";
    vibe?: "sweet" | "playful" | "deep";
  }) => Promise<Record<string, unknown>>;
  onCompleteGame: (args: {
    gameType: MiniGameType;
    title: string;
    scoreLabel: string;
    summary: string;
    compatibilityBoost?: number;
  }) => Promise<unknown>;
  onSendTruthOrDareToChat: (promptText: string) => Promise<void>;
  onBuyCredits: () => void;
  onSubscribe: () => void;
}

function getGameIcon(gameType: MiniGameType, color: string) {
  switch (gameType) {
    case "would_you_rather":
      return <Heart size={18} color={color} />;
    case "two_truths":
      return <Search size={18} color={color} />;
    case "truth_or_dare":
      return <Flame size={18} color={color} />;
    case "vibe_check":
      return <Zap size={18} color={color} />;
  }
}

export function MiniGamesSheet({
  isOpen,
  onClose,
  companionName,
  isPremium,
  credits,
  freeGamesRemainingToday,
  games,
  isStartingGame,
  onStartGame,
  onCompleteGame,
  onSendTruthOrDareToChat,
  onBuyCredits,
  onSubscribe,
}: MiniGamesSheetProps) {
  const { t } = useTranslation();
  const foregroundColor = useThemeColor("foreground");
  const backgroundColor = useThemeColor("background");
  const mutedColor = useThemeColor("muted");

  const [activeGame, setActiveGame] = useState<ActiveGameState | null>(null);
  const [isSubmittingResult, setIsSubmittingResult] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needsCredits, setNeedsCredits] = useState(false);

  const resetAndClose = () => {
    setActiveGame(null);
    setErrorMessage(null);
    setNeedsCredits(false);
    onClose();
  };

  const handleLaunchGame = async (gameType: MiniGameType) => {
    setErrorMessage(null);
    setNeedsCredits(false);

    if (gameType === "truth_or_dare") {
      setActiveGame({
        gameType: "truth_or_dare",
        vibe: "playful",
        data: null,
      });
      return;
    }

    try {
      const payload = await onStartGame({ gameType });
      if (gameType === "would_you_rather") {
        const rounds = (payload.rounds as WouldYouRatherRound[]) ?? [];
        setActiveGame({
          gameType: "would_you_rather",
          rounds,
          index: 0,
          picked: [],
        });
      } else if (gameType === "two_truths") {
        setActiveGame({
          gameType: "two_truths",
          data: payload.data as TwoTruthsData,
          guessedIndex: null,
        });
      } else if (gameType === "vibe_check") {
        const questions = (payload.questions as VibeCheckQuestion[]) ?? [];
        setActiveGame({
          gameType: "vibe_check",
          questions,
          index: 0,
          matches: 0,
          done: false,
        });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : t("alerts.tryAgainMoment");
      if (msg.includes("Insufficient credits")) {
        setNeedsCredits(true);
        setErrorMessage(t("games.insufficientCredits"));
      } else if (msg.includes("Premium required")) {
        onSubscribe();
      } else {
        setErrorMessage(msg);
      }
    }
  };

  const handleDrawTruthOrDare = async (choice: "truth" | "dare") => {
    if (activeGame?.gameType !== "truth_or_dare") return;
    setErrorMessage(null);
    setNeedsCredits(false);
    try {
      const payload = await onStartGame({
        gameType: "truth_or_dare",
        truthOrDareChoice: choice,
        vibe: activeGame.vibe,
      });
      setActiveGame({
        ...activeGame,
        data: payload.data as TruthOrDareData,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : t("alerts.tryAgainMoment");
      if (msg.includes("Insufficient credits")) {
        setNeedsCredits(true);
        setErrorMessage(t("games.insufficientCredits"));
      } else if (msg.includes("Premium required")) {
        onSubscribe();
      } else {
        setErrorMessage(msg);
      }
    }
  };

  const finishGameToChat = async (args: {
    gameType: MiniGameType;
    title: string;
    scoreLabel: string;
    summary: string;
    compatibilityBoost?: number;
  }) => {
    if (isSubmittingResult) return;
    setIsSubmittingResult(true);
    try {
      await onCompleteGame(args);
      resetAndClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : t("alerts.tryAgainMoment"),
      );
    } finally {
      setIsSubmittingResult(false);
    }
  };

  const renderHub = () => (
    <>
      {!isPremium ? (
        <Card variant="secondary" className="rounded-2xl border border-border">
          <Card.Body className="flex-row items-center justify-between gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="text-foreground font-semibold text-sm">
                {t("games.proBannerTitle")}
              </Text>
              <Text className="text-muted text-xs">
                {freeGamesRemainingToday > 0
                  ? t("games.freeLeftToday", { count: freeGamesRemainingToday })
                  : t("games.proBannerSubtitle")}
              </Text>
            </View>
            <Button size="sm" variant="secondary" onPress={onSubscribe}>
              <Crown size={14} color={foregroundColor} />
              <Button.Label className="text-foreground font-medium">
                {t("streak.goPro")}
              </Button.Label>
            </Button>
          </Card.Body>
        </Card>
      ) : null}

      {games.map((game) => {
        return (
          <Card
            key={game.id}
            variant="secondary"
            className="rounded-2xl border border-border"
          >
            <Card.Body className="gap-2.5">
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-2.5 flex-1">
                  <View className="w-8 h-8 rounded-full bg-foreground/10 items-center justify-center">
                    {getGameIcon(game.id, foregroundColor)}
                  </View>
                  <View className="flex-1">
                    <Text className="text-foreground font-semibold text-base">
                      {game.title}
                    </Text>
                  </View>
                </View>
                <Chip size="sm" variant="secondary">
                  <Chip.Label className="text-foreground">
                    {isPremium
                      ? t("games.proUnlimitedChip")
                      : freeGamesRemainingToday > 0
                        ? t("games.freeTodayChip")
                        : `${game.creditCost} cr`}
                  </Chip.Label>
                </Chip>
              </View>

              <Text className="text-muted text-xs leading-5">
                {game.subtitle}
              </Text>

              <View className="flex-row items-center justify-between pt-1">
                <Chip size="sm" variant="secondary">
                  <Chip.Label className="text-muted">
                    {game.badge} · +{game.bondXp} XP
                  </Chip.Label>
                </Chip>
                <Button
                  size="sm"
                  className="bg-foreground"
                  isDisabled={isStartingGame}
                  onPress={() => void handleLaunchGame(game.id)}
                >
                  {isStartingGame ? (
                    <Spinner size="sm" color={backgroundColor} />
                  ) : null}
                  <Button.Label className="text-background font-semibold">
                    {t("games.playButton")}
                  </Button.Label>
                </Button>
              </View>
            </Card.Body>
          </Card>
        );
      })}
    </>
  );

  const renderWouldYouRather = (
    state: Extract<ActiveGameState, { gameType: "would_you_rather" }>,
  ) => {
    const isFinished = state.index >= state.rounds.length;
    if (isFinished) {
      const matchCount = state.rounds.reduce((sum, round, idx) => {
        return sum + (state.picked[idx] === round.companionPick ? 1 : 0);
      }, 0);
      const pct = Math.round((matchCount / Math.max(1, state.rounds.length)) * 100);
      return (
        <Card variant="secondary" className="rounded-2xl border border-border">
          <Card.Body className="gap-3 items-center py-4">
            <Sparkles size={26} color={foregroundColor} />
            <Text className="text-foreground text-xl font-bold">
              {pct}% Match with {companionName}
            </Text>
            <Text className="text-muted text-sm text-center">
              You agreed on {matchCount} of {state.rounds.length} dilemmas.
            </Text>
            <Button
              className="bg-foreground"
              isDisabled={isSubmittingResult}
              onPress={() =>
                void finishGameToChat({
                  gameType: "would_you_rather",
                  title: "Would You Rather",
                  scoreLabel: `${matchCount}/${state.rounds.length} Match (${pct}%)`,
                  summary: `Agreed on ${matchCount} of ${state.rounds.length} scenarios together.`,
                })
              }
            >
              {isSubmittingResult ? (
                <Spinner size="sm" color={backgroundColor} />
              ) : null}
              <Button.Label className="text-background font-semibold">
                {t("games.postToChat")}
              </Button.Label>
            </Button>
          </Card.Body>
        </Card>
      );
    }

    const round = state.rounds[state.index];
    const currentPick = state.picked[state.index] ?? null;

    return (
      <Card variant="secondary" className="rounded-2xl border border-border">
        <Card.Body className="gap-3">
          <View className="flex-row items-center justify-between">
            <Chip size="sm" variant="secondary">
              <Chip.Label className="text-foreground">
                Round {state.index + 1} / {state.rounds.length}
              </Chip.Label>
            </Chip>
          </View>
          <Text className="text-foreground text-base font-semibold">
            {round.prompt}
          </Text>

          {(["A", "B"] as const).map((optionKey) => {
            const label = optionKey === "A" ? round.optionA : round.optionB;
            const isUserPick = currentPick === optionKey;
            const isCompanionPick =
              currentPick !== null && round.companionPick === optionKey;

            return (
              <Pressable
                key={optionKey}
                disabled={currentPick !== null}
                onPress={() => {
                  const nextPicked = [...state.picked];
                  nextPicked[state.index] = optionKey;
                  setActiveGame({ ...state, picked: nextPicked });
                }}
              >
                <View
                  className={`rounded-xl border p-3.5 gap-1 ${
                    isUserPick
                      ? "border-foreground bg-foreground/10"
                      : isCompanionPick
                        ? "border-foreground/50 bg-background"
                        : "border-border bg-background"
                  }`}
                >
                  <Text className="text-foreground text-sm font-medium">
                    {optionKey}. {label}
                  </Text>
                  {isCompanionPick ? (
                    <Text className="text-muted text-xs font-semibold">
                      {companionName}'s pick
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            );
          })}

          {currentPick !== null ? (
            <View className="bg-background rounded-xl p-3 border border-border gap-2">
              <Text className="text-foreground text-xs font-semibold">
                {currentPick === round.companionPick
                  ? `You matched! ${companionName}:`
                  : `${companionName} picked ${round.companionPick}:`}
              </Text>
              <Text className="text-muted text-xs leading-5">
                "{round.companionReason}"
              </Text>
              <Button
                size="sm"
                className="bg-foreground"
                onPress={() =>
                  setActiveGame({ ...state, index: state.index + 1 })
                }
              >
                <Button.Label className="text-background font-semibold">
                  {state.index + 1 < state.rounds.length
                    ? t("games.nextRound")
                    : t("games.seeResults")}
                </Button.Label>
              </Button>
            </View>
          ) : null}
        </Card.Body>
      </Card>
    );
  };

  const renderTwoTruths = (
    state: Extract<ActiveGameState, { gameType: "two_truths" }>,
  ) => {
    const guessed = state.guessedIndex !== null;
    const isCorrect =
      guessed && Boolean(state.data.statements[state.guessedIndex!]?.isLie);

    return (
      <Card variant="secondary" className="rounded-2xl border border-border">
        <Card.Body className="gap-3">
          <Text className="text-foreground text-base font-semibold">
            {t("games.spotTheLie", { name: companionName })}
          </Text>

          {state.data.statements.map((stmt, idx) => {
            const isSelected = state.guessedIndex === idx;
            const showLieBadge = guessed && stmt.isLie;
            return (
              <Pressable
                key={idx}
                disabled={guessed}
                onPress={() =>
                  setActiveGame({ ...state, guessedIndex: idx })
                }
              >
                <View
                  className={`rounded-xl border p-3.5 flex-row items-center gap-3 ${
                    showLieBadge
                      ? "border-foreground bg-foreground/10"
                      : isSelected
                        ? "border-muted bg-background/60"
                        : "border-border bg-background"
                  }`}
                >
                  <View className="flex-1">
                    <Text className="text-foreground text-sm leading-5">
                      {stmt.text}
                    </Text>
                  </View>
                  {guessed ? (
                    stmt.isLie ? (
                      <X size={18} color={foregroundColor} />
                    ) : (
                      <Check size={18} color={mutedColor} />
                    )
                  ) : null}
                </View>
              </Pressable>
            );
          })}

          {guessed ? (
            <View className="bg-background rounded-xl p-3 border border-border gap-2.5">
              <Text className="text-foreground font-semibold text-sm">
                {isCorrect ? t("games.goodCatch") : t("games.trickedYou")}
              </Text>
              <Text className="text-muted text-xs leading-5">
                {state.data.confession}
              </Text>
              <Button
                className="bg-foreground"
                isDisabled={isSubmittingResult}
                onPress={() =>
                  void finishGameToChat({
                    gameType: "two_truths",
                    title: "Two Truths & a Lie",
                    scoreLabel: isCorrect ? "Spotted the Lie" : "Got Fooled",
                    summary: state.data.confession,
                  })
                }
              >
                {isSubmittingResult ? (
                  <Spinner size="sm" color={backgroundColor} />
                ) : null}
                <Button.Label className="text-background font-semibold">
                  {t("games.postToChat")}
                </Button.Label>
              </Button>
            </View>
          ) : null}
        </Card.Body>
      </Card>
    );
  };

  const renderTruthOrDare = (
    state: Extract<ActiveGameState, { gameType: "truth_or_dare" }>,
  ) => {
    const vibes: Array<{
      id: "sweet" | "playful" | "deep";
      label: string;
      proOnly: boolean;
    }> = [
      { id: "sweet", label: "Sweet", proOnly: false },
      { id: "playful", label: "Playful", proOnly: false },
      { id: "deep", label: "Deep", proOnly: true },
    ];

    return (
      <Card variant="secondary" className="rounded-2xl border border-border">
        <Card.Body className="gap-3">
          <Text className="text-foreground text-sm font-semibold">
            {t("games.pickVibe")}
          </Text>
          <View className="flex-row gap-2">
            {vibes.map((item) => {
              const locked = item.proOnly && !isPremium;
              const selected = state.vibe === item.id;
              return (
                <Chip
                  key={item.id}
                  size="sm"
                  variant={selected ? "primary" : "secondary"}
                  className={selected ? "bg-foreground" : undefined}
                  onPress={() => {
                    if (locked) {
                      onSubscribe();
                      return;
                    }
                    setActiveGame({ ...state, vibe: item.id, data: null });
                  }}
                >
                  {locked ? <Lock size={12} color={mutedColor} /> : null}
                  <Chip.Label
                    className={
                      selected ? "text-background font-semibold" : "text-muted"
                    }
                  >
                    {item.label}
                  </Chip.Label>
                </Chip>
              );
            })}
          </View>

          <View className="flex-row gap-2.5 pt-1">
            <Button
              className="flex-1"
              variant="secondary"
              isDisabled={isStartingGame}
              onPress={() => void handleDrawTruthOrDare("truth")}
            >
              <Button.Label className="text-foreground">Truth</Button.Label>
            </Button>
            <Button
              className="flex-1 bg-foreground"
              isDisabled={isStartingGame}
              onPress={() => void handleDrawTruthOrDare("dare")}
            >
              <Button.Label className="text-background font-semibold">
                Dare
              </Button.Label>
            </Button>
          </View>

          {isStartingGame ? (
            <View className="py-4 items-center">
              <Spinner size="md" />
            </View>
          ) : null}

          {state.data ? (
            <View className="bg-background rounded-xl p-3.5 border border-border gap-2.5">
              <Chip size="sm" variant="secondary">
                <Chip.Label className="text-muted">
                  {state.data.choice.toUpperCase()} · {state.data.vibe}
                </Chip.Label>
              </Chip>
              <Text className="text-foreground text-base font-medium leading-6">
                {state.data.prompt}
              </Text>
              <Text className="text-muted text-xs italic">
                {state.data.companionNote}
              </Text>
              <View className="flex-row gap-2 pt-1">
                <Button
                  size="sm"
                  className="flex-1"
                  variant="secondary"
                  isDisabled={isSubmittingResult}
                  onPress={async () => {
                    const promptText = state.data?.prompt ?? "";
                    await onSendTruthOrDareToChat(
                      `[Truth or Dare] ${promptText}`,
                    );
                    resetAndClose();
                  }}
                >
                  <Button.Label className="text-foreground">
                    {t("games.sendToChat")}
                  </Button.Label>
                </Button>
                <Button
                  size="sm"
                  className="flex-1 bg-foreground"
                  isDisabled={isSubmittingResult}
                  onPress={() =>
                    void finishGameToChat({
                      gameType: "truth_or_dare",
                      title: "Truth or Dare",
                      scoreLabel: `${state.data!.choice.toUpperCase()} (${state.data!.vibe})`,
                      summary: state.data!.prompt,
                    })
                  }
                >
                  <Button.Label className="text-background font-semibold">
                    {t("games.completeXp", { xp: 4 })}
                  </Button.Label>
                </Button>
              </View>
            </View>
          ) : null}
        </Card.Body>
      </Card>
    );
  };

  const renderVibeCheck = (
    state: Extract<ActiveGameState, { gameType: "vibe_check" }>,
  ) => {
    if (state.done) {
      const total = Math.max(1, state.questions.length);
      const pct = Math.round((state.matches / total) * 100);
      const boost = Math.max(2, Math.round((state.matches / total) * 7));

      return (
        <Card variant="secondary" className="rounded-2xl border border-border">
          <Card.Body className="gap-3 items-center py-4">
            <Zap size={26} color={foregroundColor} />
            <Text className="text-foreground text-xl font-bold">
              {pct}% Chemistry Vibe
            </Text>
            <Text className="text-muted text-sm text-center">
              Synced on {state.matches} / {total} rapid picks (+{boost}% Compatibility).
            </Text>
            <Button
              className="bg-foreground"
              isDisabled={isSubmittingResult}
              onPress={() =>
                void finishGameToChat({
                  gameType: "vibe_check",
                  title: "Chemistry Speed Round",
                  scoreLabel: `${pct}% Chemistry (+${boost}%)`,
                  summary: `Matched ${state.matches} of ${total} rapid prompts with ${companionName}.`,
                  compatibilityBoost: boost,
                })
              }
            >
              {isSubmittingResult ? (
                <Spinner size="sm" color={backgroundColor} />
              ) : null}
              <Button.Label className="text-background font-semibold">
                {t("games.postToChat")}
              </Button.Label>
            </Button>
          </Card.Body>
        </Card>
      );
    }

    const q = state.questions[state.index];
    const progressPct = Math.round(((state.index + 1) / state.questions.length) * 100);

    const handlePick = (pick: "A" | "B") => {
      const matched = pick === q.companionPick ? 1 : 0;
      const nextIndex = state.index + 1;
      setActiveGame({
        ...state,
        index: nextIndex,
        matches: state.matches + matched,
        done: nextIndex >= state.questions.length,
      });
    };

    return (
      <Card variant="secondary" className="rounded-2xl border border-border">
        <Card.Body className="gap-3">
          <View className="flex-row items-center justify-between">
            <Chip size="sm" variant="secondary">
              <Chip.Label className="text-foreground">
                {state.index + 1} / {state.questions.length}
              </Chip.Label>
            </Chip>
          </View>
          <View className="h-1.5 w-full rounded-full bg-foreground/15 overflow-hidden">
            <View
              className="h-full rounded-full bg-foreground"
              style={{ width: `${progressPct}%` }}
            />
          </View>
          <Text className="text-foreground text-lg font-semibold py-1">
            {q.prompt}
          </Text>
          <Button variant="secondary" onPress={() => handlePick("A")}>
            <Button.Label className="text-foreground">{q.optionA}</Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => handlePick("B")}>
            <Button.Label className="text-foreground">{q.optionB}</Button.Label>
          </Button>
        </Card.Body>
      </Card>
    );
  };

  return (
    <CustomBottomSheet
      isOpen={isOpen}
      onClose={resetAndClose}
      snapPoints={["80%", "92%"]}
      scrollBehavior="scrollable"
    >
      <View className="px-5 pt-5 pb-3 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1">
          {activeGame ? (
            <Button
              size="sm"
              variant="secondary"
              isIconOnly
              onPress={() => {
                setActiveGame(null);
                setErrorMessage(null);
              }}
            >
              <ArrowLeft size={16} color={foregroundColor} />
            </Button>
          ) : (
            <View className="w-8 h-8 rounded-full bg-foreground/10 items-center justify-center">
              <Gamepad2 size={17} color={foregroundColor} />
            </View>
          )}
          <View className="flex-1">
            <BottomSheet.Title>{t("games.sheetTitle")}</BottomSheet.Title>
            <Text className="text-muted text-xs mt-0.5">
              {t("games.sheetSubtitle", { name: companionName })}
            </Text>
          </View>
        </View>
        <Chip size="sm" variant="secondary">
          <Coins size={12} color={mutedColor} />
          <Chip.Label className="text-foreground">{credits}</Chip.Label>
        </Chip>
      </View>

      <BottomSheetScrollView
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: 32,
          gap: 12,
        }}
        showsVerticalScrollIndicator={false}
      >
        {errorMessage ? (
          <Card variant="secondary" className="rounded-2xl border border-danger/40">
            <Card.Body className="gap-2.5">
              <Text className="text-foreground text-sm font-medium">
                {errorMessage}
              </Text>
              {needsCredits ? (
                <View className="flex-row gap-2">
                  <Button size="sm" variant="secondary" onPress={onBuyCredits}>
                    <Coins size={14} color={foregroundColor} />
                    <Button.Label className="text-foreground">
                      {t("credits.buyCredits")}
                    </Button.Label>
                  </Button>
                  <Button size="sm" variant="secondary" onPress={onSubscribe}>
                    <Crown size={14} color={foregroundColor} />
                    <Button.Label className="text-foreground">
                      {t("streak.goPro")}
                    </Button.Label>
                  </Button>
                </View>
              ) : null}
            </Card.Body>
          </Card>
        ) : null}

        {!activeGame ? renderHub() : null}
        {activeGame?.gameType === "would_you_rather"
          ? renderWouldYouRather(activeGame)
          : null}
        {activeGame?.gameType === "two_truths"
          ? renderTwoTruths(activeGame)
          : null}
        {activeGame?.gameType === "truth_or_dare"
          ? renderTruthOrDare(activeGame)
          : null}
        {activeGame?.gameType === "vibe_check"
          ? renderVibeCheck(activeGame)
          : null}
      </BottomSheetScrollView>
    </CustomBottomSheet>
  );
}
