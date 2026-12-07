"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Upload, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import type {
  AdminCoupleSceneRow,
  AdminStoryScenarioRow,
  AdminVirtualGiftRow,
  CatalogTab,
} from "../_hooks/use-catalog-admin";
import type { AnyCatalogRow } from "./catalog-item-grid";

interface CatalogItemDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: CatalogTab;
  editingItem: AnyCatalogRow | null;
  nextSortOrder: number;
  uploadCatalogImage: (file: File) => Promise<{
    imageKey: string;
    previewUrl: string;
    sizeKb: number;
  }>;
  onSaveCoupleScene: (args: {
    id?: AdminCoupleSceneRow["_id"];
    slug: string;
    title: string;
    vibe: string;
    summary: string;
    setting: string;
    isPremium: boolean;
    imageKey?: string | null;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<unknown>;
  onSaveVirtualGift: (args: {
    id?: AdminVirtualGiftRow["_id"];
    slug: string;
    name: string;
    credits: number;
    bondXp: number;
    tagline: string;
    icon: string;
    includesVoiceNote: boolean;
    imageKey?: string | null;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<unknown>;
  onSaveStoryScenario: (args: {
    id?: AdminStoryScenarioRow["_id"];
    slug: string;
    title: string;
    vibe: string;
    summary: string;
    setting: string;
    isPremium: boolean;
    imageKey?: string | null;
    sortOrder: number;
    isActive: boolean;
  }) => Promise<unknown>;
}

const GIFT_ICONS = ["coffee", "flower", "disc", "shirt", "gem", "plane"];

function toSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CatalogItemDialog({
  open,
  onOpenChange,
  tab,
  editingItem,
  nextSortOrder,
  uploadCatalogImage,
  onSaveCoupleScene,
  onSaveVirtualGift,
  onSaveStoryScenario,
}: CatalogItemDialogProps) {
  const [slug, setSlug] = useState("");
  const [titleOrName, setTitleOrName] = useState("");
  const [vibe, setVibe] = useState("Cozy");
  const [summaryOrTagline, setSummaryOrTagline] = useState("");
  const [setting, setSetting] = useState("");
  const [isPremium, setIsPremium] = useState(false);
  const [credits, setCredits] = useState("5");
  const [bondXp, setBondXp] = useState("6");
  const [icon, setIcon] = useState("coffee");
  const [includesVoiceNote, setIncludesVoiceNote] = useState(false);
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);

  const [imageKey, setImageKey] = useState<string | null | undefined>(
    undefined,
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedSizeKb, setUploadedSizeKb] = useState<number | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUploadedSizeKb(null);

    if (!editingItem) {
      setSlug("");
      setTitleOrName("");
      setVibe(tab === "storyScenario" ? "Romance" : "Cozy");
      setSummaryOrTagline("");
      setSetting("");
      setIsPremium(false);
      setCredits("5");
      setBondXp("6");
      setIcon("coffee");
      setIncludesVoiceNote(false);
      setSortOrder(String(nextSortOrder));
      setIsActive(true);
      setImageKey(undefined);
      setPreviewUrl(null);
      return;
    }

    setSlug(editingItem.slug);
    setSortOrder(String(editingItem.sortOrder));
    setIsActive(editingItem.isActive);
    setImageKey(undefined);
    setPreviewUrl(editingItem.imageUrl ?? null);

    if (tab === "virtualGift") {
      const g = editingItem as AdminVirtualGiftRow;
      setTitleOrName(g.name);
      setCredits(String(g.credits));
      setBondXp(String(g.bondXp));
      setSummaryOrTagline(g.tagline);
      setIcon(g.icon);
      setIncludesVoiceNote(g.includesVoiceNote);
    } else {
      const s = editingItem as AdminCoupleSceneRow | AdminStoryScenarioRow;
      setTitleOrName(s.title);
      setVibe(s.vibe);
      setSummaryOrTagline(s.summary);
      setSetting(s.setting);
      setIsPremium(s.isPremium);
    }
  }, [editingItem, nextSortOrder, open, tab]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const uploaded = await uploadCatalogImage(file);
      setImageKey(uploaded.imageKey);
      setPreviewUrl(uploaded.previewUrl);
      setUploadedSizeKb(uploaded.sizeKb);
      toast.success(`Compressed to WebP (${uploaded.sizeKb} KB)`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setIsUploading(false);
      e.target.value = "";
    }
  };

  const handleSave = async () => {
    const finalSlug = editingItem ? editingItem.slug : toSlug(slug || titleOrName);
    if (!finalSlug || !titleOrName.trim()) {
      toast.error("Name/title and slug are required");
      return;
    }

    setIsSaving(true);
    try {
      const parsedOrder = Number.parseInt(sortOrder, 10) || 0;
      if (tab === "coupleScene") {
        await onSaveCoupleScene({
          id: editingItem?._id as AdminCoupleSceneRow["_id"] | undefined,
          slug: finalSlug,
          title: titleOrName.trim(),
          vibe: vibe.trim() || "Cozy",
          summary: summaryOrTagline.trim(),
          setting: setting.trim(),
          isPremium,
          ...(imageKey !== undefined ? { imageKey } : {}),
          sortOrder: parsedOrder,
          isActive,
        });
      } else if (tab === "virtualGift") {
        await onSaveVirtualGift({
          id: editingItem?._id as AdminVirtualGiftRow["_id"] | undefined,
          slug: finalSlug,
          name: titleOrName.trim(),
          credits: Math.max(1, Number.parseInt(credits, 10) || 1),
          bondXp: Math.max(0, Number.parseInt(bondXp, 10) || 0),
          tagline: summaryOrTagline.trim(),
          icon,
          includesVoiceNote,
          ...(imageKey !== undefined ? { imageKey } : {}),
          sortOrder: parsedOrder,
          isActive,
        });
      } else {
        await onSaveStoryScenario({
          id: editingItem?._id as AdminStoryScenarioRow["_id"] | undefined,
          slug: finalSlug,
          title: titleOrName.trim(),
          vibe: vibe.trim() || "Romance",
          summary: summaryOrTagline.trim(),
          setting: setting.trim(),
          isPremium,
          ...(imageKey !== undefined ? { imageKey } : {}),
          sortOrder: parsedOrder,
          isActive,
        });
      }

      toast.success(editingItem ? "Catalog item updated" : "Catalog item created");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Save failed");
    } finally {
      setIsSaving(false);
    }
  };

  const headingLabel =
    tab === "coupleScene"
      ? "Couple Scene"
      : tab === "virtualGift"
        ? "Virtual Gift"
        : "Story Date";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingItem ? `Edit ${headingLabel}` : `Add ${headingLabel}`}
          </DialogTitle>
          <DialogDescription>
            Covers are automatically resized to 480px WebP and version-keyed for instant mobile caching.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          {/* Cover Image */}
          <div className="flex items-start gap-4">
            <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-lg border bg-muted">
              {previewUrl ? (
                <>
                  <img
                    src={previewUrl}
                    alt="Cover preview"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImageKey(null);
                      setPreviewUrl(null);
                      setUploadedSizeKb(null);
                    }}
                    className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white"
                    aria-label="Remove cover image"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[11px] text-muted-foreground">
                  No cover
                </div>
              )}
            </div>
            <div className="flex-1 space-y-2">
              <Label htmlFor="catalog-image-input">Cover Image (3:4 recommended)</Label>
              <label
                htmlFor="catalog-image-input"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium hover:bg-accent"
              >
                <Upload className="h-3.5 w-3.5" />
                {isUploading ? "Compressing & uploading..." : "Upload Image"}
              </label>
              <input
                id="catalog-image-input"
                type="file"
                accept="image/*"
                className="hidden"
                disabled={isUploading}
                onChange={(e) => void handleFileChange(e)}
              />
              {uploadedSizeKb ? (
                <p className="text-xs text-muted-foreground">
                  WebP ready ({uploadedSizeKb} KB)
                </p>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{tab === "virtualGift" ? "Gift Name" : "Title"}</Label>
              <Input
                value={titleOrName}
                onChange={(e) => {
                  setTitleOrName(e.target.value);
                  if (!editingItem) {
                    setSlug(toSlug(e.target.value));
                  }
                }}
                placeholder={
                  tab === "virtualGift" ? "Matcha Latte" : "Rainy Café Polaroid"
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label>Slug (unique ID)</Label>
              <Input
                value={slug}
                disabled={Boolean(editingItem)}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="rainy-cafe-polaroid"
                className="font-mono text-xs"
              />
            </div>
          </div>

          {tab === "virtualGift" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Credits</Label>
                <Input
                  type="number"
                  min={1}
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bond XP</Label>
                <Input
                  type="number"
                  min={0}
                  value={bondXp}
                  onChange={(e) => setBondXp(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Chat Bubble Icon</Label>
                <Select value={icon} onValueChange={setIcon}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {GIFT_ICONS.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Vibe Tag</Label>
                <Input
                  value={vibe}
                  onChange={(e) => setVibe(e.target.value)}
                  placeholder="Cozy"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Short Summary (AI / Admin context)</Label>
                <Input
                  value={summaryOrTagline}
                  onChange={(e) => setSummaryOrTagline(e.target.value)}
                  placeholder="Warm drinks in a corner booth"
                />
              </div>
            </div>
          )}

          {tab === "virtualGift" ? (
            <div className="space-y-1.5">
              <Label>Reaction Prompt Hint</Label>
              <Input
                value={summaryOrTagline}
                onChange={(e) => setSummaryOrTagline(e.target.value)}
                placeholder="Warm & cozy pick-me-up"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>
                {tab === "coupleScene"
                  ? "AI Image Scene Setting Prompt"
                  : "AI Story Scene Setting Prompt"}
              </Label>
              <Textarea
                rows={3}
                value={setting}
                onChange={(e) => setSetting(e.target.value)}
                placeholder="Describe lighting, surroundings, and atmosphere..."
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Sort Order</Label>
              <Input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              />
            </div>

            {tab === "virtualGift" ? (
              <div className="flex items-center gap-2 pt-6">
                <Switch
                  checked={includesVoiceNote}
                  onCheckedChange={setIncludesVoiceNote}
                />
                <Label>Includes Voice Note</Label>
              </div>
            ) : (
              <div className="flex items-center gap-2 pt-6">
                <Switch checked={isPremium} onCheckedChange={setIsPremium} />
                <Label>Pro Only</Label>
              </div>
            )}

            <div className="flex items-center gap-2 pt-6">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              <Label>Active in App</Label>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => void handleSave()}
            disabled={isSaving || isUploading}
          >
            {isSaving ? "Saving..." : editingItem ? "Save Changes" : "Create Item"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
