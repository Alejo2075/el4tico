import { describe, expect, it } from "vitest";
import { stripMetadata } from "./jpeg";

const segment = (marker: number, data: string) => [0xff, marker, 0, data.length + 2, ...Buffer.from(data)];
const scan = [...segment(0xda, "s"), 1, 2, 3, 0xff, 0xd9];

describe("stripMetadata", () => {
  it("removes EXIF and comments and anything after the image", () => {
    const file = Uint8Array.from([0xff, 0xd8, ...segment(0xe1, "Exif-gps"), ...segment(0xfe, "note"),
      ...segment(0xdb, "table"), ...scan, ...Buffer.from("trailing")]);
    const clean = stripMetadata(file)!;
    expect(clean.includes("Exif")).toBe(false);
    expect(clean.includes("note")).toBe(false);
    expect(clean.includes("trailing")).toBe(false);
    expect(clean.includes("table")).toBe(true);
  });

  it("refuses other files and truncated images", () => {
    expect(stripMetadata(Uint8Array.from(Buffer.from("<svg></svg>")))).toBeNull();
    expect(stripMetadata(Uint8Array.from([0xff, 0xd8, ...segment(0xda, "s"), 1, 2]))).toBeNull();
  });
});
