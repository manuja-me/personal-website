import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import satori, { type Font } from "satori";
import sharp from "sharp";
import { decompress as decompressWoff2 } from "wawoff2";
import { siteConfig as site } from "../data/site";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

export type OgSectionKey = "projects" | "writing" | "uses";

export const projectOgPath = (slug: string) => `/og/projects/${slug}.png`;
export const writingOgPath = (slug: string) => `/og/writing/${slug}.png`;
export const sectionOgPath = (section: OgSectionKey) => `/og/${section}.png`;

export interface OgCardInput {
  eyebrow: string;
  title: string;
  description: string;
  meta?: string;
  tags?: string[];
}

const require = createRequire(import.meta.url);

let fontsPromise: Promise<Font[]> | undefined;

async function readWoff2AsTtf(specifier: string): Promise<Buffer> {
  const compressed = await readFile(require.resolve(specifier));
  const decompressed = await decompressWoff2(compressed);
  return Buffer.from(decompressed);
}

function loadOgFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const [serif400, sans400, sans500, sans600] = await Promise.all([
        readFile(
          require.resolve("@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff")
        ),
        readWoff2AsTtf("@fontsource/libre-franklin/files/libre-franklin-latin-400-normal.woff2"),
        readWoff2AsTtf("@fontsource/libre-franklin/files/libre-franklin-latin-500-normal.woff2"),
        readWoff2AsTtf("@fontsource/libre-franklin/files/libre-franklin-latin-600-normal.woff2"),
      ]);

      return [
        { name: "Source Serif 4", data: serif400, weight: 400, style: "normal" },
        { name: "Libre Franklin", data: sans400, weight: 400, style: "normal" },
        { name: "Libre Franklin", data: sans500, weight: 500, style: "normal" },
        { name: "Libre Franklin", data: sans600, weight: 600, style: "normal" },
      ];
    })();
  }
  return fontsPromise;
}

function truncateText(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  const sliced = normalized.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced).trimEnd()}…`;
}

function pickTitleFontSize(title: string): number {
  if (title.length <= 22) return 76;
  if (title.length <= 36) return 64;
  if (title.length <= 52) return 56;
  return 48;
}

function buildOgCardElement(card: OgCardInput) {
  const title = truncateText(card.title, 84);
  const description = truncateText(card.description, 150);
  const titleFontSize = pickTitleFontSize(title);
  const tags = (card.tags ?? []).slice(0, 4);
  const host = new URL(site.url).host;

  return {
    type: "div",
    props: {
      style: {
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#ffffff",
        color: "#111111",
        fontFamily: "Libre Franklin",
      },
      children: [
        {
          type: "div",
          props: {
            style: {
              width: "100%",
              height: "8px",
              backgroundColor: "#1a4be0",
              flexShrink: 0,
            },
          },
        },
        {
          type: "div",
          props: {
            style: {
              flex: 1,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              padding: "52px 72px 48px 72px",
            },
            children: [
              // Header: M. monogram + eyebrow pill
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  },
                  children: [
                    {
                      type: "svg",
                      props: {
                        width: 60,
                        height: 40,
                        viewBox: "0 0 48 32",
                        children: [
                          {
                            type: "path",
                            props: {
                              d: "M0 30 11 2h8l2 15L32 2h8l-7 28h-8l5-16-11 16h-4l-2-16-6 16Z",
                              fill: "#111111",
                            },
                          },
                          {
                            type: "circle",
                            props: {
                              cx: 42,
                              cy: 26,
                              r: 4.5,
                              fill: "#1a4be0",
                            },
                          },
                        ],
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          backgroundColor: "#f4f4f4",
                          border: "1px solid #e5e5e5",
                          borderRadius: "999px",
                          padding: "9px 20px",
                          fontSize: "18px",
                          fontWeight: 500,
                          color: "#111111",
                        },
                        children: [
                          {
                            type: "div",
                            props: {
                              style: {
                                width: "8px",
                                height: "8px",
                                borderRadius: "999px",
                                backgroundColor: "#1a4be0",
                              },
                            },
                          },
                          card.eyebrow,
                        ],
                      },
                    },
                  ],
                },
              },
              // Main content: title + description
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: "22px",
                    maxWidth: "1020px",
                  },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          fontFamily: "Source Serif 4",
                          fontSize: `${titleFontSize}px`,
                          fontWeight: 400,
                          lineHeight: 1.08,
                          letterSpacing: "-0.03em",
                          color: "#111111",
                        },
                        children: title,
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: {
                          fontFamily: "Libre Franklin",
                          fontSize: "24px",
                          fontWeight: 400,
                          lineHeight: 1.48,
                          color: "#4d4d4d",
                          maxWidth: "940px",
                        },
                        children: description,
                      },
                    },
                  ],
                },
              },
              // Footer: author + domain + optional tags/meta
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderTop: "1px solid #e5e5e5",
                    paddingTop: "26px",
                  },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: "14px",
                          fontSize: "20px",
                        },
                        children: [
                          {
                            type: "span",
                            props: {
                              style: {
                                fontWeight: 600,
                                color: "#111111",
                              },
                              children: site.author,
                            },
                          },
                          {
                            type: "span",
                            props: {
                              style: {
                                color: "#9a9a9a",
                              },
                              children: "·",
                            },
                          },
                          {
                            type: "span",
                            props: {
                              style: {
                                fontWeight: 500,
                                color: "#1a4be0",
                              },
                              children: host,
                            },
                          },
                        ],
                      },
                    },
                    tags.length > 0
                      ? {
                          type: "div",
                          props: {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            },
                            children: tags.map((tag) => ({
                              type: "div",
                              props: {
                                style: {
                                  backgroundColor: "#f4f4f4",
                                  border: "1px solid #e5e5e5",
                                  borderRadius: "999px",
                                  padding: "6px 14px",
                                  fontSize: "16px",
                                  fontWeight: 500,
                                  color: "#333333",
                                },
                                children: tag,
                              },
                            })),
                          },
                        }
                      : card.meta
                        ? {
                            type: "div",
                            props: {
                              style: {
                                fontSize: "18px",
                                fontWeight: 500,
                                color: "#6b6b6b",
                              },
                              children: card.meta,
                            },
                          }
                        : {
                            type: "div",
                            props: {
                              style: {
                                fontSize: "18px",
                                fontWeight: 400,
                                color: "#6b6b6b",
                              },
                              children: site.location,
                            },
                          },
                  ],
                },
              },
            ],
          },
        },
      ],
    },
  };
}

export async function renderOgCardPng(card: OgCardInput): Promise<Buffer> {
  const fonts = await loadOgFonts();
  const element = buildOgCardElement(card);
  // Satori accepts plain React-like VDOM objects ({ type, props }) at runtime.
  const svg = await satori(element as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts,
  });

  return sharp(Buffer.from(svg))
    .resize(OG_WIDTH, OG_HEIGHT)
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();
}
