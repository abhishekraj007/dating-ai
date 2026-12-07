"use client";

import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { ProtectedRoute } from "@/components/protected-route";
import { PageShell } from "@/components/admin/page-shell";
import { PageHeader } from "@/components/admin/page-header";
import { StatChip } from "@/components/admin/stat-chip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  useCatalogAdmin,
  type CatalogTab,
} from "./_hooks/use-catalog-admin";
import { CatalogItemGrid, type AnyCatalogRow } from "./_components/catalog-item-grid";
import { CatalogItemDialog } from "./_components/catalog-item-dialog";

const TABS: Array<{ id: CatalogTab; label: string }> = [
  { id: "coupleScene", label: "Couple Scenes" },
  { id: "virtualGift", label: "Virtual Gifts" },
  { id: "storyScenario", label: "Story Dates" },
];

export default function CatalogPage() {
  const {
    catalog,
    isLoading,
    isSeeding,
    uploadCatalogImage,
    seedDefaults,
    upsertCoupleScene,
    upsertVirtualGift,
    upsertStoryScenario,
    toggleActive,
    deleteItem,
  } = useCatalogAdmin();

  const [activeTab, setActiveTab] = useState<CatalogTab>("coupleScene");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnyCatalogRow | null>(null);

  const activeItems: AnyCatalogRow[] =
    activeTab === "coupleScene"
      ? (catalog?.coupleScenes ?? [])
      : activeTab === "virtualGift"
        ? (catalog?.virtualGifts ?? [])
        : (catalog?.storyScenarios ?? []);

  const activeCount = activeItems.filter((item) => item.isActive).length;
  const withCoverCount = activeItems.filter((item) => Boolean(item.imageUrl)).length;

  const handleOpenCreate = () => {
    setEditingItem(null);
    setDialogOpen(true);
  };

  const handleEdit = (item: AnyCatalogRow) => {
    setEditingItem(item);
    setDialogOpen(true);
  };

  const handleDelete = (item: AnyCatalogRow) => {
    const label = "name" in item ? item.name : item.title;
    if (!window.confirm(`Delete "${label}"? Existing chat history stays intact.`)) {
      return;
    }
    void deleteItem(activeTab, item._id);
  };

  return (
    <ProtectedRoute>
      <PageShell>
        <PageHeader
          title="Catalog"
          subtitle="Manage Couple Photo scenes, Virtual Gifts, and Story Dates with WebP covers."
          actions={
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void seedDefaults()}
                disabled={isSeeding}
              >
                <RefreshCw
                  className={`mr-1.5 h-3.5 w-3.5 ${isSeeding ? "animate-spin" : ""}`}
                />
                {isSeeding ? "Seeding..." : "Seed Defaults"}
              </Button>
              <Button size="sm" onClick={handleOpenCreate}>
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                Add Item
              </Button>
            </>
          }
        />

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatChip label="Total" value={activeItems.length} />
            <StatChip label="Active" value={activeCount} />
            <StatChip label="Custom Cover" value={withCoverCount} />
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="aspect-[3/4] w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <CatalogItemGrid
            tab={activeTab}
            items={activeItems}
            onEdit={handleEdit}
            onToggleActive={(id, checked) =>
              void toggleActive(activeTab, id, checked)
            }
            onDelete={handleDelete}
            onSeedDefaults={() => void seedDefaults()}
          />
        )}

        <CatalogItemDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          tab={activeTab}
          editingItem={editingItem}
          nextSortOrder={activeItems.length}
          uploadCatalogImage={uploadCatalogImage}
          onSaveCoupleScene={upsertCoupleScene}
          onSaveVirtualGift={upsertVirtualGift}
          onSaveStoryScenario={upsertStoryScenario}
        />
      </PageShell>
    </ProtectedRoute>
  );
}
