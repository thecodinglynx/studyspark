"use client";

import { useState } from "react";
import type { LineageChartData, LineageNode } from "@/lib/lineage";

export type NodeTone =
  | "selected"
  | "teacher"
  | "student"
  | "ancestor"
  | "blank"
  | "correct"
  | "wrong"
  | "dim";

const TONES: Record<NodeTone, { fill: string; stroke: string; text: string }> = {
  selected: { fill: "#fde68a", stroke: "#b45309", text: "#111827" },
  teacher: { fill: "#bfdbfe", stroke: "#1d4ed8", text: "#111827" },
  student: { fill: "#bbf7d0", stroke: "#15803d", text: "#111827" },
  ancestor: { fill: "#e0e7ff", stroke: "#4f46e5", text: "#111827" },
  blank: { fill: "#fef9c3", stroke: "#a16207", text: "#111827" },
  correct: { fill: "#bbf7d0", stroke: "#15803d", text: "#111827" },
  wrong: { fill: "#fecaca", stroke: "#b91c1c", text: "#111827" },
  dim: { fill: "#f8fafc", stroke: "#cbd5e1", text: "#94a3b8" },
};

const PLAIN = { fill: "#ffffff", stroke: "#334155", text: "#111827" };

const ZOOMS = [0.5, 0.75, 1, 1.5];

interface LineageChartProps {
  chart: LineageChartData;
  tones?: Record<string, NodeTone>;
  // Text shown instead of a node's name, for blanked-out boxes.
  labels?: Record<string, string>;
  // Lines to draw bold, as "from>to". When given, the other lines are faded.
  highlighted?: ReadonlySet<string>;
  showNotes?: boolean;
  // Which nodes can be tapped.
  clickable?: (node: LineageNode) => boolean;
  onSelect?: (node: LineageNode) => void;
}

export function LineageChart({
  chart,
  tones = {},
  labels = {},
  highlighted,
  showNotes = false,
  clickable,
  onSelect,
}: LineageChartProps) {
  const [zoom, setZoom] = useState(0.75);
  const [x, y, width, height] = chart.viewBox;
  const kinds = new Map(chart.nodes.map((node) => [node.id, node.kind]));

  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-xs text-slate-400">
        <span>Zoom</span>
        {ZOOMS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={zoom === value}
            onClick={() => setZoom(value)}
            className={`rounded-full px-3 py-1 ${
              zoom === value ? "bg-blue-500 text-white" : "bg-slate-800"
            }`}
          >
            {value * 100}%
          </button>
        ))}
      </div>
      <div className="scrollbar-thin max-h-[70vh] overflow-auto rounded-2xl bg-white">
        <svg
          width={width * zoom}
          height={height * zoom}
          viewBox={`${x} ${y} ${width} ${height}`}
          fontFamily="Helvetica, Arial, sans-serif"
          role="group"
          aria-label="Lineage chart"
        >
          <defs>
            <marker
              id="lineage-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="8"
              markerHeight="8"
              orient="auto-start-reverse"
            >
              <path d="M0,0 L10,5 L0,10Z" fill="context-stroke" />
            </marker>
          </defs>

          {chart.edges.map((edge) => {
            const key = `${edge.from}>${edge.to}`;
            const bold =
              highlighted?.has(key) ||
              (edge.twoWay && highlighted?.has(`${edge.to}>${edge.from}`));
            // A style or title is joined by a dashed line with no arrow: the
            // person taught or holds it, so there is no direction to show.
            const teaching = kinds.get(edge.to) === "person";
            return (
              <path
                key={key}
                d={edge.path}
                fill="none"
                stroke={bold ? "#1d4ed8" : "#334155"}
                strokeWidth={bold ? 3.5 : 1.6}
                strokeOpacity={highlighted && !bold ? 0.2 : 1}
                strokeDasharray={teaching ? undefined : "6 5"}
                markerEnd={teaching ? "url(#lineage-arrow)" : undefined}
                markerStart={
                  teaching && edge.twoWay ? "url(#lineage-arrow)" : undefined
                }
              />
            );
          })}

          {chart.nodes.map((node) => {
            const tone = tones[node.id] ? TONES[tones[node.id]] : PLAIN;
            const canClick = Boolean(onSelect && (clickable?.(node) ?? true));
            const lines = labels[node.id] ? [labels[node.id]] : node.lines;
            const size = node.lines.length > 2 ? 15 : 17;
            const lineHeight = size * 1.18;
            const cx = node.x + node.width / 2;
            const cy = node.y + node.height / 2;

            return (
              <g
                key={node.id}
                role={canClick ? "button" : undefined}
                tabIndex={canClick ? 0 : undefined}
                aria-label={canClick ? lines.join(" ") : undefined}
                style={canClick ? { cursor: "pointer" } : undefined}
                onClick={canClick ? () => onSelect!(node) : undefined}
                onKeyDown={
                  canClick
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelect!(node);
                        }
                      }
                    : undefined
                }
              >
                <rect
                  x={node.x}
                  y={node.y}
                  width={node.width}
                  height={node.height}
                  rx={node.kind === "person" ? 0 : node.height / 2}
                  fill={tone.fill}
                  stroke={tone.stroke}
                  strokeWidth={1.8}
                />
                {lines.map((line, index) => (
                  <text
                    key={index}
                    x={cx}
                    y={
                      cy -
                      ((lines.length - 1) * lineHeight) / 2 +
                      index * lineHeight +
                      size * 0.35
                    }
                    fontSize={size}
                    textAnchor="middle"
                    fill={tone.text}
                  >
                    {line}
                  </text>
                ))}
              </g>
            );
          })}

          {showNotes &&
            chart.notes.map((note, index) => (
              <text
                key={index}
                fontSize={18}
                fontStyle="italic"
                fill="#1d4ed8"
                textAnchor={note.anchor}
              >
                {note.lines.map((line, lineIndex) => (
                  <tspan key={lineIndex} x={note.x} y={note.y + lineIndex * 21}>
                    {line}
                  </tspan>
                ))}
              </text>
            ))}
        </svg>
      </div>
    </div>
  );
}
