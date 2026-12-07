// UGC avatar identity profile — one consistent avatar per user, with 5 outfit references.
export const DEFAULT_AVATAR = {
  personaName: 'Jordan',
  ageDescription: 'late 20s creator',
  hairStyle: 'short textured, natural color',
  outfitTags: ['street-casual','studio-clean','gym-casual','evening-casual','promo-tee'],
  motionExpressiveness: 'medium',
  voiceNotes: 'warm, direct, 15-25 second read pace',
  safeZonePreference: '9:16 with top hook zone and bottom subtitle-safe zone',
};
export function createAvatarProfile(overrides={}) {
  return { ...DEFAULT_AVATAR, ...overrides, outfitTags: Array.isArray(overrides.outfitTags)?overrides.outfitTags:DEFAULT_AVATAR.outfitTags.slice() };
}
export function formatAvatarReference(profile) {
  return { personaName: profile.personaName, referenceSummary: profile.hairStyle+', '+profile.ageDescription, outfitTags: profile.outfitTags, motion: profile.motionExpressiveness, voiceNotes: profile.voiceNotes, safeZone: profile.safeZonePreference, disclosureNote: 'AI-generated avatar. Human-edited script. Verified product claims only.' };
}
