import { inferCorridor } from '../services/commuteAnalyzer';

const DISRUPTION = /\b(block(ed)?|delay(s|ed)?|late|divert(ed|s)?|rerout(e|ed)|cancel(led|ed|lation)?s?|suspend(ed)?|snag|bunch(ed|ing)?|waterlog(ged|ging)?|jam|failure|repairs?|congestion|curtailed|behind schedule)\b/i;

/** Splits pasted text into lines and reports which ones read as a disruption notice. */
export function getParserDiagnostics(text: string) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !/^-{3,}$/.test(line));
  const matched = lines.filter(line => DISRUPTION.test(line));
  return {
    matchedCount: matched.length,
    corridors: [...new Set(matched.map(inferCorridor))],
    unmatched: lines.filter(line => !DISRUPTION.test(line)),
  };
}
