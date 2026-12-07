"use client";

import { Pencil, Trash2, Mic, Crown, ImageOff } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/admin/empty-state";
import type {
  AdminCoupleSceneRow,
  AdminStoryScenarioRow,
  AdminVirtualGiftRow,
  CatalogTab,
} from "../_hooks/use-catalog-admin";

export type AnyCatalogRow =
  | AdminCoupleSceneRow
  | AdminVirtualGiftRow
  | AdminStoryScenarioRow;

interface CatalogItemGridProps {
  tab: CatalogTab;
  items: AnyCatalogRow[];
  onEdit: (item: AnyCatalogRow) => void;
  onToggleActive: (id: string, isActive: boolean) => void;
  onDelete: (item: AnyCatalogRow) => void;
  onSeedDefaults: () => void;
}

export function CatalogItemGrid({
  tab,
  items,
  onEdit,
  onToggleActive,
  onDelete,
  onSeedDefaults,
}: CatalogItemGridProps) {
  if (items.length === 0) {
    return (
      <div className="space-y-4">
        <EmptyState
          title="No catalog items yet"
          description="Seed the built-in defaults or create a custom item with a WebP cover."
        />
        <div className="flex justify-center">
          <Button onClick={onSeedDefaults} size="sm">
            Seed Default Catalog
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => {
        const displayTitle =
          tab === "virtualGift"
            ? (item as AdminVirtualGiftRow).name
            : (item as AdminCoupleSceneRow | AdminStoryScenarioRow).title;

        const isGift = tab === "virtualGift";
        const giftRow = isGift ? (item as AdminVirtualGiftRow) : null;
        const sceneRow = !isGift
          ? (item as AdminCoupleSceneRow | AdminStoryScenarioRow)
          : null;

        return (
          <Card
            key={item._id}
            className="overflow-hidden border-border/70 transition-opacity"
          >
            <div className="relative aspect-[3/4] w-full bg-muted">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={displayTitle}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-muted-foreground">
                  <ImageOff className="h-7 w-7 opacity-40" />
                  <span className="text-xs">Bundled fallback cover</span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
              <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                <Badge variant="secondary" className="bg-black/65 text-white">
                  #{item.sortOrder}
                </Badge>
                {sceneRow?.isPremium ? (
                  <Badge className="gap-1 bg-amber-500/90 text-black">
                    <Crown className="h-3 w-3" />
                    Pro
                  </Badge>
                ) : null}
                {giftRow ? (
                  <Badge variant="secondary" className="bg-black/65 text-white">
                    {giftRow.credits} cr · +{giftRow.bondXp} XP
                  </Badge>
                ) : null}
                {giftRow?.includesVoiceNote ? (
                  <Badge variant="secondary" className="gap-1 bg-black/65 text-white">
                    <Mic className="h-3 w-3" />
                    Voice
                  </Badge>
                ) : null}
              </div>
              <div className="absolute inset-x-3 bottom-3">
                <p className="truncate text-base font-semibold text-white">
                  {displayTitle}
                </p>
                <p className="truncate font-mono text-[11px] text-white/75">
                  {item.slug}
                </p>
              </div>
            </div>

            <CardContent className="flex items-center justify-between gap-2 p-3">
              <div className="flex items-center gap-2">
                <Switch
                  checked={item.isActive}
                  onCheckedChange={(checked) =>
                    onToggleActive(item._id, checked)
                  }
                />
                <span className="text-xs text-muted-foreground">
                  {item.isActive ? "Active" : "Hidden"}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onEdit(item)}
                  aria-label={`Edit ${displayTitle}`}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => onDelete(item)}
                  aria-label={`Delete ${displayTitle}`}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
