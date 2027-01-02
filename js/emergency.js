import { EMERGENCY_NUMBER } from "./config.js";

const keywords = [
  "fire", "gas leak", "gas smell", "electric shock", "live wire",
  "fallen pole", "flood", "flooded", "building collapse", "explosion",
  "injured"
];

export function isPossibleEmergency(complaint) {
  if (!complaint) {
    return false;
  }
  if (complaint.emergency === true) {
    return true;
  }
  const text = `${complaint.title || ""} ${complaint.description || ""}`.toLowerCase();
  return keywords.some((keyword) => text.includes(keyword));
}

export function emergencyText() {
  return `Possible emergency. Call local emergency services immediately at ${EMERGENCY_NUMBER}. This system is not an emergency channel.`;
}
