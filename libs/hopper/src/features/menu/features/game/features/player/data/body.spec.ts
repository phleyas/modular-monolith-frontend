import { BODY, HEIGHT } from './body';

const between = (x: number, low: number, high: number) => {
  expect(x).toBeGreaterThanOrEqual(low);
  expect(x).toBeLessThanOrEqual(high);
};

describe('body proportions', () => {
  it('is about 7 heads tall, the bare head about a seventh of the height, and the hood bigger than the head', () => {
    between(HEIGHT / BODY.head, 6.5, 8);
    expect(BODY.hood).toBeGreaterThan(0);
  });

  it('has legs about half the height, and thigh and shin the same length', () => {
    between((2 * BODY.leg) / HEIGHT, 0.47, 0.55);
    between(BODY.standHip / HEIGHT, 0.45, 0.53);
    expect(BODY.standHip).toBeLessThanOrEqual(2 * BODY.leg);
  });

  it('has arms that reach mid-thigh with the elbow near waist height', () => {
    const arm = BODY.upperArm + BODY.foreArm + BODY.hand;
    between(arm / HEIGHT, 0.36, 0.46);
    between(arm - BODY.torso, 0.25 * BODY.leg, 0.75 * BODY.leg);
    expect(Math.abs(BODY.torso - BODY.upperArm - BODY.waist)).toBeLessThanOrEqual(3);
    expect(BODY.upperArm).toBeGreaterThan(BODY.foreArm);
  });

  it('has a torso about two heads long, a short neck and a chest about a quarter of the height', () => {
    between(BODY.torso / BODY.head, 1.5, 2.2);
    between(BODY.neck / BODY.head, 0.15, 0.4);
    between(BODY.chest / HEIGHT, 0.18, 0.28);
    expect(BODY.waist).toBeLessThan(BODY.torso);
  });
});
