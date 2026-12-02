import { describe, expect, it } from "vitest";
import { fitsOpening, nextOpenTime, openStatusFor } from "@/lib/openingHours";

// 2026-12-07 = lunedì, 2026-12-12 = sabato, 2026-12-13 = domenica
describe("openStatusFor", () => {
  it("24/7", () => expect(openStatusFor("24/7", "2026-12-07")).toEqual({ kind: "open", intervals: [[0, 1440]] }));
  it("giorno aperto con intervalli multipli", () => {
    expect(openStatusFor("Mo-Fr 09:00-13:00,15:00-19:00", "2026-12-07")).toEqual({ kind: "open", intervals: [[540, 780], [900, 1140]] });
  });
  it("giorno di chiusura non elencato", () => expect(openStatusFor("Tu-Su 09:00-18:00", "2026-12-07").kind).toBe("closed"));
  it("chiusura esplicita (off)", () => expect(openStatusFor("Mo-Sa 09:00-18:00; Su off", "2026-12-13").kind).toBe("closed"));
  it("regola successiva sovrascrive la precedente", () => {
    expect(openStatusFor("Mo-Su 09:00-18:00; Sa 10:00-14:00", "2026-12-12")).toEqual({ kind: "open", intervals: [[600, 840]] });
  });
  it("costrutti non supportati → unknown (nessuna invenzione)", () => {
    expect(openStatusFor("Mo-Fr 09:00-18:00; PH off", "2026-12-07").kind).toBe("unknown");
    expect(openStatusFor("sunrise-sunset", "2026-12-07").kind).toBe("unknown");
    expect(openStatusFor("Apr-Oct Mo-Su 09:00-18:00", "2026-12-07").kind).toBe("unknown");
  });
  it("assenza di dati → unknown", () => expect(openStatusFor(undefined, "2026-12-07").kind).toBe("unknown"));
  it("mezzanotte come fine", () => expect(openStatusFor("Mo-Su 18:00-00:00", "2026-12-07")).toEqual({ kind: "open", intervals: [[1080, 1440]] }));
});

describe("fitsOpening / nextOpenTime", () => {
  const s = openStatusFor("Mo-Su 09:00-13:00,15:00-19:00", "2026-12-07");
  it("dentro un intervallo", () => expect(fitsOpening(s, 10 * 60, 60)).toBe(true));
  it("nella pausa pranzo", () => expect(fitsOpening(s, 13 * 60 + 30, 60)).toBe(false));
  it("unknown → null", () => expect(fitsOpening({ kind: "unknown" }, 600, 60)).toBeNull());
  it("prossima apertura", () => { expect(nextOpenTime(s, 7 * 60)).toBe(540); expect(nextOpenTime(s, 13 * 60 + 10)).toBe(900); expect(nextOpenTime(s, 20 * 60)).toBeNull(); });
});
