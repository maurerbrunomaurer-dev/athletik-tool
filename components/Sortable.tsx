"use client";
// Liste, deren Reihenfolge per Drag & Drop (Griff ⋮⋮) UND per ↑/↓-Pfeilen geändert werden kann.
// Funktioniert mit Maus, Finger (iPhone/iPad) und Tastatur.
import { useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export type RowTools = {
  grip: React.ReactNode; // Griff zum Ziehen
  up: React.ReactNode; // ↑-Knopf
  down: React.ReactNode; // ↓-Knopf
};

type Props<T extends { id: string }> = {
  items: T[];
  onReorder: (ids: string[]) => void | Promise<void>;
  className: string; // CSS-Klasse jeder Zeile (z. B. "vrow" oder "gcard")
  rowClass?: (item: T) => string;
  rowStyle?: (item: T) => React.CSSProperties; // z. B. farbiger Rand je Abschnitt
  children: (item: T, tools: RowTools, index: number) => React.ReactNode;
};

function Row<T extends { id: string }>({ item, index, count, className, style, move, children }: {
  item: T;
  style?: React.CSSProperties;
  index: number;
  count: number;
  className: string;
  move: (from: number, to: number) => void;
  children: (item: T, tools: RowTools, index: number) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const tools: RowTools = {
    grip: (
      <button type="button" className="grip" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Ziehen zum Verschieben">
        ⋮⋮
      </button>
    ),
    up: (
      <button type="button" className="btn sm" disabled={index === 0} onClick={() => move(index, index - 1)} aria-label="Nach oben">↑</button>
    ),
    down: (
      <button type="button" className="btn sm" disabled={index === count - 1} onClick={() => move(index, index + 1)} aria-label="Nach unten">↓</button>
    ),
  };
  return (
    <div ref={setNodeRef} className={`${className} ${isDragging ? "dragging" : ""}`} style={{ ...style, transform: CSS.Translate.toString(transform), transition }}>
      {children(item, tools, index)}
    </div>
  );
}

export function SortableList<T extends { id: string }>({ items, onReorder, className, rowClass, rowStyle, children }: Props<T>) {
  // Neue Reihenfolge sofort zeigen, bis die Datenbank sie bestätigt hat
  const [pending, setPending] = useState<string[] | null>(null);
  const ids = items.map((i) => i.id);
  const confirmed = pending && pending.join() === ids.join();
  const order = pending && !confirmed && pending.length === ids.length ? pending : ids;
  const shown = order.map((id) => items.find((i) => i.id === id)!).filter(Boolean);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return;
    const next = arrayMove(order, from, to);
    setPending(next);
    try {
      await onReorder(next);
    } catch {
      setPending(null);
    }
  }

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return;
    move(order.indexOf(String(e.active.id)), order.indexOf(String(e.over.id)));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        {shown.map((item, i) => (
          <Row key={item.id} item={item} index={i} count={shown.length} className={`${className} ${rowClass?.(item) ?? ""}`} style={rowStyle?.(item)} move={move}>
            {children}
          </Row>
        ))}
      </SortableContext>
    </DndContext>
  );
}
