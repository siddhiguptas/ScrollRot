import type { RotStage } from "@scrollrot/shared";

export interface RottyVisualSpec {
  stage: RotStage;
  bodyFill: string;
  stroke: string;
  spotOpacity: number;
  mood: "perk" | "flat" | "tired" | "dizzy" | "compost";
}

export const ROTTY_SPECS: Record<RotStage, RottyVisualSpec> = {
  fresh: {
    stage: "fresh",
    bodyFill: "#FACC15",
    stroke: "#111111",
    spotOpacity: 0,
    mood: "perk",
  },
  wilting: {
    stage: "wilting",
    bodyFill: "#D4C66A",
    stroke: "#27272A",
    spotOpacity: 0.3,
    mood: "flat",
  },
  brown: {
    stage: "brown",
    bodyFill: "#A16207",
    stroke: "#111111",
    spotOpacity: 0.75,
    mood: "tired",
  },
  rotten: {
    stage: "rotten",
    bodyFill: "#713F12",
    stroke: "#111111",
    spotOpacity: 1,
    mood: "dizzy",
  },
  compost: {
    stage: "compost",
    bodyFill: "#52525B",
    stroke: "#111111",
    spotOpacity: 1,
    mood: "compost",
  },
};

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  return el;
}

/**
 * Renders Rotty (the banana mascot that browns as you scroll and perks up on focus)
 * as a crisp inline SVG inside Shadow DOM or UI surfaces.
 */
export function createRottySvg(doc: Document, stage: RotStage, sizePx = 20): SVGElement {
  const spec = ROTTY_SPECS[stage];
  const svg = svgEl(doc, "svg", {
    width: String(sizePx),
    height: String(sizePx),
    viewBox: "0 0 24 24",
    fill: "none",
    "aria-hidden": "true",
  });

  // Curved banana body
  svg.appendChild(
    svgEl(doc, "path", {
      d: "M17.5 4.2C18.6 4.7 18.8 6.4 17.8 8.7C15.9 13.1 11.7 17.1 6.7 18.8C5.2 19.3 3.9 18.9 3.7 17.7C3.6 16.8 4.4 16.0 5.7 15.3C9.2 13.5 12.6 10.2 14.3 6.2C14.9 4.7 16.2 3.7 17.5 4.2Z",
      fill: spec.bodyFill,
      stroke: spec.stroke,
      "stroke-width": "1.6",
      "stroke-linejoin": "round",
    }),
  );

  // Stem tip
  svg.appendChild(
    svgEl(doc, "path", {
      d: "M17.2 4.1L18.4 2.8",
      stroke: "#422006",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
    }),
  );

  // Bruise spots appear as Rotty wilts/browns
  if (spec.spotOpacity > 0) {
    svg.appendChild(
      svgEl(doc, "circle", {
        cx: "12.5",
        cy: "12.5",
        r: "1.1",
        fill: "#451A03",
        opacity: String(spec.spotOpacity),
      }),
    );
    svg.appendChild(
      svgEl(doc, "circle", {
        cx: "8.8",
        cy: "15.8",
        r: "0.9",
        fill: "#451A03",
        opacity: String(spec.spotOpacity),
      }),
    );
  }

  // Eyes / expression
  if (spec.mood === "perk") {
    svg.appendChild(svgEl(doc, "circle", { cx: "14.5", cy: "8.8", r: "0.8", fill: "#111111" }));
    svg.appendChild(
      svgEl(doc, "path", {
        d: "M13.2 10.6C13.8 11.2 14.8 11.1 15.4 10.4",
        stroke: "#111111",
        "stroke-width": "1.2",
        "stroke-linecap": "round",
      }),
    );
  } else if (spec.mood === "flat" || spec.mood === "tired") {
    svg.appendChild(
      svgEl(doc, "path", {
        d: "M13.6 9.0H15.3M12.8 11.2H14.8",
        stroke: "#111111",
        "stroke-width": "1.2",
        "stroke-linecap": "round",
      }),
    );
  } else {
    // Dizzy / compost X eye
    svg.appendChild(
      svgEl(doc, "path", {
        d: "M13.6 8.2L15.1 9.7M15.1 8.2L13.6 9.7",
        stroke: "#FAF9F6",
        "stroke-width": "1.2",
        "stroke-linecap": "round",
      }),
    );
  }

  return svg;
}
