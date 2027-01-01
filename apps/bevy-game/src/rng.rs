/// Hopper-style mulberry32, so the same seed always builds the same map.
pub fn seeded_random(seed: u32) -> impl FnMut() -> f32 {
    let mut seed_state = seed;
    move || {
        seed_state = seed_state.wrapping_add(0x6d2b79f5);
        let mut mixed = (seed_state ^ (seed_state >> 15)).wrapping_mul(1 | seed_state);
        mixed = mixed.wrapping_add((mixed ^ (mixed >> 7)).wrapping_mul(61 | mixed)) ^ mixed;
        ((mixed ^ (mixed >> 14)) as f32) / 4294967296.0
    }
}
