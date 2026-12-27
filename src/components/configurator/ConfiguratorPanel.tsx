"use client";

import { useEffect, useRef, useState } from "react";
import { SHOE_PARTS, getShoePart } from "@/lib/configurator/shoe-parts";
import { useConfiguratorStore } from "@/lib/configurator/store";
import { ColorPicker } from "./ColorPicker";
import { MaterialPicker } from "./MaterialPicker";
import { OrderSheet } from "./OrderSheet";

type Tab = "color" | "material";

export function ConfiguratorPanel() {
  const selectedPartId = useConfiguratorStore((s) => s.selectedPartId);
  const selection = useConfiguratorStore((s) => s.parts[s.selectedPartId]);
  const setPartColor = useConfiguratorStore((s) => s.setPartColor);
  const setPartMaterial = useConfiguratorStore((s) => s.setPartMaterial);
  const applyToAll = useConfiguratorStore((s) => s.applyToAll);
  const resetAll = useConfiguratorStore((s) => s.resetAll);
  const [tab, setTab] = useState<Tab>("color");
  const [orderOpen, setOrderOpen] = useState(false);

  const part = getShoePart(selectedPartId)!;
  // Suela y taco solo llevan color: ahí no hay pestaña de material.
  const activeTab: Tab = part.supports.material ? tab : "color";

  return (
    <section
      aria-label="Personalización"
      className="flex shrink-0 flex-col rounded-t-3xl bg-paper shadow-[0_-6px_24px_rgb(60_45_30/0.12)] lg:h-full lg:w-[400px] lg:rounded-none lg:shadow-[-6px_0_24px_rgb(60_45_30/0.08)]"
    >
      <PartTabs />

      <div className="h-[268px] overflow-y-auto px-4 lg:h-auto lg:flex-1 lg:px-6">
        {part.supports.material && (
          <div
            role="tablist"
            aria-label="Qué cambiar"
            className="mb-1.5 grid grid-cols-2 rounded-full bg-[#e6dfd5] p-1 lg:hidden"
          >
            {(["color", "material"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setTab(id)}
                className={`h-9 rounded-full text-sm font-medium ${
                  activeTab === id ? "bg-card shadow-sm" : "text-muted"
                }`}
              >
                {id === "color" ? "Color" : "Material"}
              </button>
            ))}
          </div>
        )}

        <div className={activeTab === "color" ? "" : "hidden lg:block"}>
          <ColorPicker
            value={selection.colorHex}
            onChange={(hex) => setPartColor(part.id, hex)}
          />
        </div>

        {part.supports.material && (
          <div className={`pt-2 lg:pt-6 ${activeTab === "material" ? "" : "hidden lg:block"}`}>
            <p className="mb-3 hidden text-sm text-muted lg:block">Material</p>
            <MaterialPicker
              value={selection.materialVariantId}
              colorHex={selection.colorHex}
              onChange={(id) => setPartMaterial(part.id, id)}
            />
          </div>
        )}
        <div className="h-3" />
      </div>

      <div className="flex items-center gap-2 border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:px-6 lg:pb-6">
        <button
          type="button"
          onClick={() => applyToAll(part.id)}
          className="h-12 rounded-full border border-line bg-card px-4 text-sm font-medium"
        >
          Pintar todo igual
        </button>
        <button
          type="button"
          onClick={() => setOrderOpen(true)}
          className="h-12 flex-1 rounded-full bg-ink text-base font-semibold text-card"
        >
          Ver mi diseño
        </button>
      </div>

      <OrderSheet
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        onReset={() => {
          resetAll();
          setOrderOpen(false);
        }}
      />
    </section>
  );
}

function PartTabs() {
  const parts = useConfiguratorStore((s) => s.parts);
  const selectedPartId = useConfiguratorStore((s) => s.selectedPartId);
  const selectPart = useConfiguratorStore((s) => s.selectPart);
  const hoverPart = useConfiguratorStore((s) => s.hoverPart);
  const listRef = useRef<HTMLDivElement>(null);

  // Al tocar una parte en el modelo, su botón puede estar fuera de vista.
  useEffect(() => {
    const list = listRef.current;
    const button = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!list || !button) return;
    list.scrollTo({
      left: button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2,
      behavior: "smooth",
    });
  }, [selectedPartId]);

  return (
    <div
      ref={listRef}
      role="group"
      aria-label="Parte del zapato"
      className="no-scrollbar relative flex shrink-0 gap-2 overflow-x-auto px-4 py-3 lg:flex-wrap lg:px-6 lg:pb-4 lg:pt-7"
    >
      {SHOE_PARTS.map((part) => {
        const active = part.id === selectedPartId;
        return (
          <button
            key={part.id}
            type="button"
            aria-pressed={active}
            onClick={() => selectPart(part.id)}
            onMouseEnter={() => hoverPart(part.id)}
            onMouseLeave={() => hoverPart(null)}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-full pl-2 pr-4 text-[15px] font-medium ${
              active ? "bg-ink text-card" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)]"
            }`}
          >
            <span
              aria-hidden
              className={`h-7 w-7 rounded-full border ${active ? "border-white/50" : "border-black/15"}`}
              style={{ backgroundColor: parts[part.id].colorHex }}
            />
            {part.label}
          </button>
        );
      })}
    </div>
  );
}
