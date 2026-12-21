// Body measurements in local units: hip joint at the origin, x forward, y down. Proportions follow an adult of
// about 7 heads: legs about half the height, arms reaching mid-thigh, elbows at waist height.
export const BODY = {
  leg: 16, // thigh and shin (knee to sole) are equal
  standHip: 31.6, // hip joint above the ground when standing, legs slightly bent
  torso: 17.5, // hip joint to shoulder joint
  neck: 2.5, // shoulder joint to chin
  head: 9, // chin to the crown of the bare head under the hood
  hood: 4, // how far the hood stands above the crown
  waist: 9, // hip joint to the natural waist
  chest: 13, // chest width as drawn in three-quarter view
  upperArm: 10.5,
  foreArm: 8.5,
  hand: 6.4, // as drawn by drawHand
} as const;

export const HEIGHT = BODY.standHip + BODY.torso + BODY.neck + BODY.head + BODY.hood;
