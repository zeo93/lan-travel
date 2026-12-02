/** Codici WMO (Open-Meteo) → etichetta italiana e emoji. */
export function weatherInfo(code: number): { label: string; emoji: string; rainy: boolean } {
  if (code === 0) return { label: "Sereno", emoji: "☀️", rainy: false };
  if (code <= 2) return { label: "Poco nuvoloso", emoji: "🌤️", rainy: false };
  if (code === 3) return { label: "Coperto", emoji: "☁️", rainy: false };
  if (code === 45 || code === 48) return { label: "Nebbia", emoji: "🌫️", rainy: false };
  if (code >= 51 && code <= 57) return { label: "Pioggerella", emoji: "🌦️", rainy: true };
  if (code >= 61 && code <= 67) return { label: "Pioggia", emoji: "🌧️", rainy: true };
  if (code >= 71 && code <= 77) return { label: "Neve", emoji: "❄️", rainy: true };
  if (code >= 80 && code <= 82) return { label: "Rovesci", emoji: "🌧️", rainy: true };
  if (code === 85 || code === 86) return { label: "Rovesci di neve", emoji: "🌨️", rainy: true };
  if (code >= 95) return { label: "Temporale", emoji: "⛈️", rainy: true };
  return { label: "Variabile", emoji: "⛅", rainy: false };
}

export const SEASON_TIPS: Record<string, string[]> = {
  primavera: ["Clima mite: ideale per camminare, porta uno strato leggero e un k-way.", "Parchi e giardini sono al meglio: valuta una pausa all'aperto.", "Le giornate si allungano: pianifica le visite all'aperto nel pomeriggio."],
  estate: ["Visita musei e luoghi al chiuso nelle ore più calde (12–16).", "Porta acqua, protezione solare e cappello.", "Sfrutta mattina presto e tardo pomeriggio per le attrazioni all'aperto."],
  autunno: ["Giornate più corte: pianifica prima le attrazioni all'aperto.", "Porta un ombrello: le piogge sono più frequenti.", "Ottimo periodo per gastronomia e mercati locali."],
  inverno: ["Giornate brevi: concentra le visite all'aperto tra le 10 e le 16.", "Controlla gli orari ridotti: molti luoghi hanno aperture invernali.", "Musei, caffè storici e mercati coperti sono ottime alternative."],
};
