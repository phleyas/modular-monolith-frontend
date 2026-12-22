export const BODY = {
  leg: 16,
  standHip: 31.6,
  torso: 17.5,
  neck: 2.5,
  head: 9,
  hood: 4,
  waist: 9,
  chest: 13,
  upperArm: 10.5,
  foreArm: 8.5,
  hand: 6.4,
} as const;

export const HEIGHT = BODY.standHip + BODY.torso + BODY.neck + BODY.head + BODY.hood;
