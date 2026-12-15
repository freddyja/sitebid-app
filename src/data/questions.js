export const DISCOVERY_QUESTIONS = [
  {key:"client-name", field:"name", prompt:"What's your name?", type:"client-text", placeholder:"Full name"},
  {key:"client-phone", field:"phone", prompt:"What's the best phone number to reach you?", type:"client-text", placeholder:"Phone number"},
  {key:"client-email", field:"email", prompt:"What's your email address?", type:"client-text", placeholder:"Email address"},
  {key:"client-address", field:"address", prompt:"What's the property address for this project?", type:"client-text", placeholder:"Street address, city, zip"},
  {key:"co-decision-maker", prompt:"Is anyone else involved in decisions for this project — spouse, partner, family member?", type:"text", placeholder:"Name and relationship (optional)"},
  {key:"access-notes", prompt:"Any access notes for the property — gate code, lockbox, alarm, which door to use?", type:"text", placeholder:"e.g. gate code 1234, use side door"},
  {key:"budget", prompt:"Do you have a budget in mind for this project?", type:"choice", options:[
    "Yes, I have a specific number", "I have a general range in mind", "No specific budget yet", "Prefer not to share"
  ]},
  {key:"budget-amount", showIf:a=>a.budget===0||a.budget===1, prompt:"What's your budget or budget range?", type:"text", placeholder:"e.g. $25,000–30,000"},
  {key:"materials-known", prompt:"Do you already know what materials and finishes you want?", type:"choice", options:[
    "Yes, fully decided", "I have some ideas, need guidance", "No, I need full design help"
  ]},
  {key:"materials-purchase", prompt:"Would you like us to purchase the materials, or will you provide them?", type:"choice", options:[
    "We purchase everything (standard)", "I will provide my own materials", "A mix of both"
  ]},
  {key:"design-needed", prompt:"Do you need design services or 3D renderings?", type:"choice", options:[
    "Yes, full design package", "Just need help with selections", "No, I have my own plans or designer"
  ]},
  {key:"timeline", prompt:"What's your ideal timeline or start date?", type:"text", placeholder:"e.g. ASAP, in 2-3 months, no rush"},
  {key:"living-during", prompt:"Will you be living in the home during construction?", type:"choice", options:[
    "Yes", "No, we'll be away or staying elsewhere", "Partially — some rooms unaffected"
  ]},
  {key:"property-type", prompt:"Is this your primary residence, a rental, or are you preparing to sell?", type:"choice", options:[
    "Primary residence", "Rental / investment property", "Preparing to sell"
  ]},
  {key:"motivation", prompt:"What's driving this project?", type:"choice", options:[
    "Outdated / cosmetic update", "Storm, water, or other damage", "Preparing to sell", "Aging in place / accessibility", "Growing family / more space", "Other"
  ]},
  {key:"other-quotes", prompt:"Have you gotten other quotes for this project?", type:"choice", options:[
    "Yes", "No", "Not yet, but planning to"
  ]},
  {key:"hoa", prompt:"Do you need HOA or condo association approval before starting?", type:"choice", options:[
    "Yes", "No", "Not sure"
  ]},
  {key:"pets-kids", prompt:"Any pets or small children we should plan around for dust/safety containment?", type:"choice", options:[
    "Yes", "No"
  ]},
  {key:"referral", prompt:"How did you hear about us?", type:"choice", options:[
    "Referral from friend or family", "Online search", "Social media", "Repeat client", "Saw our work in person", "Other"
  ]},
  {key:"contact-pref", prompt:"Best way and time to reach you?", type:"text", placeholder:"e.g. text, evenings after 6pm"},
];

export { PROJECT_TYPES } from './scopes/registry.js';

/** Phone sections hide tiles after this many until Show all. */
export const PHONE_TILE_LIMIT = 4;

/**
 * Home picker. A key with no scope file is skipped.
 * Future files should use these keys: bedroom, living, dining, laundry, office,
 * hallways, entry, pantry, hvac, insulation, painting, trim, windows,
 * exteriordoors, siding, roofing, gutters, exteriorpaint, decks, patios, porches,
 * driveways, fencing, landscaping, pools, carports, garage, attic, basement,
 * garageconversion, addition, wholedemo.
 */
export const LANDING_SECTIONS = [
  { key: "kitchens", types: ["kitchen"] },
  { key: "bathrooms", types: ["bathroom"] },
  { key: "closets", types: ["closet"] },
  { key: "systems", groups: [
    { key: "interior", types: ["electrical", "plumbing", "hvac", "drywall", "insulation", "flooring", "painting", "trim"] },
    { key: "exterior", types: ["roofing", "siding", "windows", "exteriordoors", "gutters", "exteriorpaint"] },
  ]},
  { key: "features", groups: [
    { key: "indoor", types: ["fireplace", "entcenter", "drybar"] },
    { key: "outdoor", types: ["decks", "patios", "porches", "pools", "fencing", "landscaping", "driveways", "carports"] },
  ]},
  { key: "other", groups: [
    { key: "rooms", types: ["bedroom", "living", "dining", "laundry", "office", "hallways", "entry", "pantry", "garage", "attic", "basement", "garageconversion", "addition", "wholedemo"] },
    { key: "admin", types: ["design", "engineering", "custom", "changeorder"] },
  ]},
];

/** Flatten a section into labeled rows. A section without groups is one unlabeled row. */
export function sectionRows(section) {
  if (section.groups) return section.groups;
  return [{ key: "", types: section.types || [] }];
}
