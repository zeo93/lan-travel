import { describe, expect, it } from "vitest";
import { classify, classifyWiki, elementToPlace, estimateDuration } from "@/lib/server/places";
import { buildQuery } from "@/lib/server/overpass";

describe("classify (tag OSM)", () => {
  it("museo", () => expect(classify({ tourism: "museum" })?.category).toBe("museum"));
  it("monumento storico", () => expect(classify({ historic: "castle" })?.category).toBe("monument"));
  it("parco", () => expect(classify({ leisure: "park" })?.category).toBe("nature"));
  it("ristorante", () => expect(classify({ amenity: "restaurant" })?.category).toBe("food"));
  it("discoteca", () => expect(classify({ amenity: "nightclub" })?.category).toBe("nightlife"));
  it("tag irrilevanti → null", () => expect(classify({ highway: "residential" })).toBeNull());
});

describe("elementToPlace", () => {
  it("non inventa dati assenti", () => {
    const p = elementToPlace({ type: "node", id: 1, lat: 41.9, lon: 12.5, tags: { name: "Museo X", tourism: "museum" } }, "it")!;
    expect(p.openingHours).toBeUndefined();
    expect(p.cost).toBe("unknown");
    expect(p.address).toBeUndefined();
    expect(p.description).toBeUndefined();
  });
  it("legge orari, prezzi, indirizzo e wikidata dai tag", () => {
    const p = elementToPlace({ type: "way", id: 9, center: { lat: 41.9, lon: 12.5 }, tags: { name: "Colosseo", "name:it": "Colosseo", tourism: "attraction", opening_hours: "Mo-Su 09:00-19:00", fee: "yes", charge: "18 EUR", "addr:street": "Piazza del Colosseo", "addr:housenumber": "1", "addr:city": "Roma", wikidata: "Q10285", wikipedia: "it:Colosseo" } }, "it")!;
    expect(p.id).toBe("way-9");
    expect(p.openingHours).toBe("Mo-Su 09:00-19:00");
    expect(p.cost).toBe("paid");
    expect(p.costText).toBe("18 EUR");
    expect(p.address).toBe("Piazza del Colosseo 1, Roma");
    expect(p.wikipedia).toEqual({ lang: "it", title: "Colosseo" });
    expect(p.hidden).toBe(false);
  });
  it("fee=no → gratuito; viewpoint → probabilmente gratuito (dedotto)", () => {
    expect(elementToPlace({ type: "node", id: 2, lat: 1, lon: 1, tags: { name: "A", tourism: "museum", fee: "no" } }, "it")!.cost).toBe("free");
    expect(elementToPlace({ type: "node", id: 3, lat: 1, lon: 1, tags: { name: "B", tourism: "viewpoint" } }, "it")!.cost).toBe("likely-free");
  });
  it("segnala chiusure presenti nei dati", () => {
    const p = elementToPlace({ type: "node", id: 4, lat: 1, lon: 1, tags: { name: "C", tourism: "museum", opening_hours: "off" } }, "it")!;
    expect(p.closedNote).toMatch(/chiuso/i);
    expect(p.openingHours).toBeUndefined();
  });
  it("luoghi senza nome o coordinate vengono scartati", () => {
    expect(elementToPlace({ type: "node", id: 5, lat: 1, lon: 1, tags: { tourism: "museum" } }, "it")).toBeNull();
    expect(elementToPlace({ type: "node", id: 6, tags: { name: "X", tourism: "museum" } }, "it")).toBeNull();
  });
  it("luogo senza riferimenti enciclopedici è 'poco noto'", () => {
    expect(elementToPlace({ type: "node", id: 7, lat: 1, lon: 1, tags: { name: "Belvedere", tourism: "viewpoint" } }, "it")!.hidden).toBe(true);
  });
});

describe("classifyWiki", () => {
  it("riconosce un monumento", () => expect(classifyWiki("Colosseo", "Il Colosseo è il più grande anfiteatro romano")?.category).toBe("monument"));
  it("scarta stazioni e quartieri", () => {
    expect(classifyWiki("Roma Termini", "La stazione di Roma Termini è la principale stazione ferroviaria")).toBeNull();
    expect(classifyWiki("Monti", "Monti è il primo rione di Roma")).toBeNull();
  });
});

describe("durate e query", () => {
  it("stima per tipologia", () => { expect(estimateDuration("tourism=museum", "museum")).toBe(120); expect(estimateDuration("amenity=cafe", "food")).toBe(30); });
  it("la query Overpass contiene solo le categorie richieste", () => {
    const q = buildQuery(41.9, 12.5, 3000, ["museum"]);
    expect(q).toContain("museum");
    expect(q).not.toContain("restaurant");
    expect(q).toContain("around:3000,41.9,12.5");
  });
});

describe("regressioni di qualità", () => {
  it("le vie e gli istituti non sono attrazioni", () => {
    expect(classifyWiki("Via di San Giovanni in Laterano", "Via di San Giovanni in Laterano è una strada del rione Monti")).toBeNull();
    expect(classifyWiki("Casa provinciale delle Piccole sorelle dei poveri", "Istituto religioso con sede in un palazzo")).toBeNull();
    expect(classifyWiki("Clivus Scauri", "Il Clivus Scauri è una strada antica")).toBeNull();
  });
  it("un monumento da OSM non viene dedotto gratuito", () => {
    expect(elementToPlace({ type: "way", id: 1, lat: 1, lon: 1, tags: { name: "Colosseo", historic: "monument" } }, "it")!.cost).toBe("unknown");
  });
});
