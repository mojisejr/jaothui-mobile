import { chromosomeReportUrl, parentChip } from "../recordLinks";
import { fit, movePage } from "../reportZoom";

const files = "https://wtnqjxerhmdnqszkhbvs.supabase.co/storage/v1/object/public/slipstorage/";
const chip = "764040226600083";

test("opens registry reports and current edit uploads without treating unrelated files as reports", () => {
  for (const path of ["dna/363.jpeg", "dna/20.png?v=2", `operations/${"b".repeat(64)}/e057ec73-c42a-4d8b-84d0-96716df715db/dna.jpg`]) {
    expect(chromosomeReportUrl(files + path)).toBe(files + path);
  }
  for (const value of [null, "", "N/A", "0", "file:///dna/363.jpg", "https://example.org/dna/363.jpeg",
    files + "buffalo/363.jpg", files + "dna/../other.jpg", files + "dna/363.jpg#fragment"]) {
    expect(chromosomeReportUrl(value)).toBeNull();
  }
});

test("does not link a missing parent, invalid path or the record itself", () => {
  for (const value of [null, "0", "000", '""', " ", "N/A", "../123", "123?456", chip]) {
    expect(parentChip(value, chip)).toBeNull();
  }
});

describe("zooming a portrait report in a tall viewport", () => {
  const frame = { width: 300, height: 600, aspect: 0.75 };
  it("keeps the point between the fingers anchored while zooming and moving", () => {
    expect(movePage(frame, fit, 2, { x: 50, y: 40 }, { x: 60, y: 30 }))
      .toEqual({ scale: 2, x: -40, y: -50 });
  });
  it("allows every edge to be reached without panning into empty margins and fits again", () => {
    const enlarged = movePage(frame, fit, 2, fit, { x: -900, y: 900 });
    expect(enlarged).toEqual({ scale: 2, x: -150, y: 100 });
    expect(movePage(frame, enlarged, 0.25, fit, fit)).toEqual(fit);
    expect(movePage(frame, fit, 99, fit, fit).scale).toBe(6);
  });
});
