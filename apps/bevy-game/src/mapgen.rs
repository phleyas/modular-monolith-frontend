use crate::rng::seeded_random;
use serde::{Deserialize, Serialize};

pub const MAP_CELLS: usize = 96;
pub const MAP_VERTS: usize = MAP_CELLS + 1;
pub const WORLD_SIZE: f32 = 128.0;
pub const HALF_WORLD: f32 = WORLD_SIZE * 0.5;

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq)]
pub struct Spot {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

impl Spot {
    pub fn new(x: f32, y: f32, z: f32) -> Self {
        Self { x, y, z }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Rock {
    pub center: Spot,
    pub size: Spot,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Plate {
    pub center: Spot,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct CrateSpawn {
    pub center: Spot,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Seal {
    pub center: Spot,
    pub order: u8,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub enum LandmarkKind {
    RuinedArch,
    Monolith,
    BannerPole,
    MesaSpire,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Landmark {
    pub center: Spot,
    pub yaw: f32,
    pub scale: f32,
    pub kind: LandmarkKind,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct MapDef {
    pub seed: u32,
    pub id: String,
    pub heights: Vec<f32>,
    pub courtyard_y: f32,
    pub cave_y: f32,
    pub spawns: [Spot; 2],
    pub rocks: Vec<Rock>,
    pub landmarks: Vec<Landmark>,
    pub plates: [Plate; 2],
    pub crates: [CrateSpawn; 2],
    pub gate: Spot,
    pub shards: Vec<Spot>,
    pub seals: [Seal; 3],
    pub cave_entry: Spot,
    pub cave_exit: Spot,
}

impl MapDef {
    pub fn height_at(&self, x: f32, z: f32) -> f32 {
        sample_height(&self.heights, x, z)
    }

    pub fn on_courtyard(&self, x: f32, z: f32) -> bool {
        (x.abs() < 14.0) && (z - 12.0).abs() < 14.0
    }

    pub fn in_cave(&self, x: f32, y: f32, z: f32) -> bool {
        y < self.cave_y + 6.0 && x.abs() < 10.0 && z < self.cave_entry.z + 2.0 && z > self.cave_exit.z - 4.0
    }

    pub fn on_safe_ground(&self, x: f32, y: f32, z: f32) -> bool {
        self.on_courtyard(x, z) || self.in_cave(x, y, z) || self.near_rock(x, z)
    }

    fn near_rock(&self, x: f32, z: f32) -> bool {
        self.rocks.iter().any(|rock| {
            (x - rock.center.x).abs() < rock.size.x * 0.55 && (z - rock.center.z).abs() < rock.size.z * 0.55
        })
    }
}

pub fn generate_map(seed: u32) -> MapDef {
    let mut random = seeded_random(seed);
    let mut heights = vec![0.0; MAP_VERTS * MAP_VERTS];
    for z in 0..MAP_VERTS {
        for x in 0..MAP_VERTS {
            let wx = vert_to_world(x);
            let wz = vert_to_world(z);
            heights[index(x, z)] = dune_height(wx, wz, seed, &mut random);
        }
    }

    let courtyard_y = 2.4;
    flatten(&mut heights, 0.0, 10.0, 16.0, courtyard_y);
    flatten(&mut heights, 0.0, 22.0, 8.0, courtyard_y);

    let cave_y = courtyard_y - 0.2;
    let cave_entry = Spot::new(0.0, cave_y, -16.0);
    flatten(&mut heights, 0.0, -18.0, 12.0, cave_y);

    let spawn_a = Spot::new(-2.2, courtyard_y + 1.1, 22.0);
    let spawn_b = Spot::new(2.2, courtyard_y + 1.1, 22.0);

    let plate_shift = (random() - 0.5) * 3.0;
    let p0_x = -5.0 + plate_shift;
    let p1_x = 5.0 - plate_shift;
    let p0_y = sample_height(&heights, p0_x, 8.0);
    let p1_y = sample_height(&heights, p1_x, 8.0);
    let plates = [
        Plate {
            center: Spot::new(p0_x, p0_y, 8.0),
        },
        Plate {
            center: Spot::new(p1_x, p1_y, 8.0),
        },
    ];
    let crates = [
        CrateSpawn {
            center: Spot::new(-3.0, courtyard_y + 0.55, 14.0),
        },
        CrateSpawn {
            center: Spot::new(3.2, courtyard_y + 0.55, 13.2),
        },
    ];
    let gate = Spot::new(0.0, courtyard_y + 1.6, 1.2);

    let mut rocks = vec![
        Rock {
            center: Spot::new(-9.5, cave_y + 4.0, -18.0),
            size: Spot::new(8.0, 8.0, 14.0),
        },
        Rock {
            center: Spot::new(9.5, cave_y + 4.0, -18.0),
            size: Spot::new(8.0, 8.0, 14.0),
        },
        Rock {
            center: Spot::new(0.0, cave_y + 7.4, -22.0),
            size: Spot::new(12.0, 1.2, 8.0),
        },
    ];
    for _ in 0..7 {
        let x = (random() - 0.5) * 96.0;
        let z = (random() - 0.5) * 96.0;
        if (x.abs() < 18.0 && z > -6.0) || (x.abs() < 14.0 && z < -8.0) {
            continue;
        }
        let y = sample_height(&heights, x, z);
        rocks.push(Rock {
            center: Spot::new(x, y + 1.6, z),
            size: Spot::new(4.2 + random() * 5.2, 3.0 + random() * 3.2, 4.2 + random() * 5.2),
        });
        flatten(&mut heights, x, z, 5.5, y);
    }

    let mut landmarks = Vec::new();
    let kinds = [
        LandmarkKind::RuinedArch,
        LandmarkKind::Monolith,
        LandmarkKind::BannerPole,
        LandmarkKind::MesaSpire,
    ];
    for i in 0..22 {
        let angle = (i as f32 / 22.0) * std::f32::consts::TAU + (random() - 0.5) * 0.35;
        let radius = 19.0 + random() * 37.0;
        let x = angle.cos() * radius;
        let z = angle.sin() * radius * 0.92 + 2.0;
        if x.abs() > HALF_WORLD - 6.0 || z.abs() > HALF_WORLD - 6.0 {
            continue;
        }
        if (x.abs() < 16.0 && (z - 12.0).abs() < 15.0) || (x.abs() < 13.0 && z < -8.0) {
            continue;
        }
        let near_rock = rocks.iter().any(|r| {
            ((x - r.center.x).powi(2) + (z - r.center.z).powi(2)).sqrt()
                < r.size.x.max(r.size.z) * 0.75 + 2.5
        });
        if near_rock {
            continue;
        }
        let y = sample_height(&heights, x, z);
        landmarks.push(Landmark {
            center: Spot::new(x, y, z),
            yaw: random() * std::f32::consts::TAU,
            scale: 0.8 + random() * 0.7,
            kind: kinds[(i + (random() * 4.0) as usize) % kinds.len()],
        });
    }

    let mut shards = Vec::new();
    for i in 0..4 {
        let angle = random() * std::f32::consts::TAU;
        let radius = 18.0 + random() * 28.0;
        let x = angle.cos() * radius;
        let z = angle.sin() * radius * 0.7 + 8.0;
        let on_yard = x.abs() < 14.0 && (z - 12.0).abs() < 14.0;
        if on_yard {
            continue;
        }
        let y = sample_height(&heights, x, z) + 0.7;
        shards.push(Spot::new(x, y, z));
        let _ = i;
    }
    if shards.is_empty() {
        shards.push(Spot::new(20.0, sample_height(&heights, 20.0, 20.0) + 0.7, 20.0));
    }
    shards.push(Spot::new(-4.0, cave_y + 0.8, -22.0));
    shards.push(Spot::new(4.0, cave_y + 0.8, -26.0));

    let mut order = [0_u8, 1, 2];
    for i in (1..3).rev() {
        let j = (random() * (i as f32 + 1.0)).floor() as usize;
        order.swap(i, j);
    }
    let seals = [
        Seal {
            center: Spot::new(-5.5, cave_y + 1.0, -21.0),
            order: order[0],
        },
        Seal {
            center: Spot::new(0.0, cave_y + 1.0, -24.0),
            order: order[1],
        },
        Seal {
            center: Spot::new(5.5, cave_y + 1.0, -21.0),
            order: order[2],
        },
    ];

    MapDef {
        seed,
        id: format!("random:dune:{seed}"),
        heights,
        courtyard_y,
        cave_y,
        spawns: [spawn_a, spawn_b],
        rocks,
        landmarks,
        plates,
        crates,
        gate,
        shards,
        seals,
        cave_entry,
        cave_exit: Spot::new(0.0, cave_y + 1.0, -28.0),
    }
}

#[cfg(test)]
pub fn puzzle_is_solvable(map: &MapDef) -> bool {
    let both_plates_in_yard = map.plates.iter().all(|plate| map.on_courtyard(plate.center.x, plate.center.z));
    let crates_in_yard = map.crates.iter().all(|item| map.on_courtyard(item.center.x, item.center.z));
    let gate_blocks_cave = map.gate.z < map.spawns[0].z && map.gate.z > map.cave_entry.z;
    let seals_ordered = {
        let mut seen = [false; 3];
        for seal in &map.seals {
            if seal.order > 2 || seen[seal.order as usize] {
                return false;
            }
            seen[seal.order as usize] = true;
        }
        seen.iter().all(|flag| *flag)
    };
    both_plates_in_yard && crates_in_yard && gate_blocks_cave && seals_ordered && map.shards.len() >= 4
}

fn dune_height(x: f32, z: f32, seed: u32, random: &mut impl FnMut() -> f32) -> f32 {
    let _ = random;
    // Per-seed wind angle so dune ridges sweep naturally across the desert.
    let wind_angle = (seed as f32 * 0.73).sin() * 0.45 + 0.55;
    let (sa, ca) = wind_angle.sin_cos();
    let rx = x * ca - z * sa;
    let rz = x * sa + z * ca;

    // Gentle low-frequency warp gives sinuous, organic desert dune crests.
    let warp = (value_noise(rx * 0.022, rz * 0.022, seed.wrapping_add(7)) - 0.5) * 14.0;
    let crest_phase = (rz + warp) * 0.145;
    let primary_ridge = 1.0 - crest_phase.sin().abs().powf(0.75);

    let secondary_phase = (rx * 0.065 - rz * 0.045)
        + value_noise(x * 0.04, z * 0.04, seed.wrapping_add(23)) * 2.4;
    let secondary_wave = (secondary_phase.sin() * 0.5 + 0.5).powf(1.2);

    let swell = value_noise(x * 0.028, z * 0.028, seed.wrapping_add(13));
    let ripple = value_noise(x * 0.13, z * 0.13, seed.wrapping_add(41));

    // Gently lift the far basin rim so the desert feels vast and cradled.
    let edge_dist = (x.abs().max(z.abs()) - 48.0).max(0.0) / 16.0;
    let rim_lift = edge_dist * edge_dist * 3.8;

    0.8 + primary_ridge * 3.4 + secondary_wave * 1.45 + swell * 2.6 + ripple * 0.35 + rim_lift
}

fn value_noise(x: f32, z: f32, seed: u32) -> f32 {
    let x0 = x.floor();
    let z0 = z.floor();
    let tx = fade(x - x0);
    let tz = fade(z - z0);
    let a = hash2(x0 as i32, z0 as i32, seed);
    let b = hash2(x0 as i32 + 1, z0 as i32, seed);
    let c = hash2(x0 as i32, z0 as i32 + 1, seed);
    let d = hash2(x0 as i32 + 1, z0 as i32 + 1, seed);
    lerp(lerp(a, b, tx), lerp(c, d, tx), tz)
}

fn hash2(x: i32, z: i32, seed: u32) -> f32 {
    let mut n = (x as u32).wrapping_mul(374761393) ^ (z as u32).wrapping_mul(668265263) ^ seed;
    n = (n ^ (n >> 13)).wrapping_mul(1274126177);
    (n as f32) / u32::MAX as f32
}

fn fade(t: f32) -> f32 {
    t * t * (3.0 - 2.0 * t)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn flatten(heights: &mut [f32], cx: f32, cz: f32, radius: f32, target: f32) {
    for z in 0..MAP_VERTS {
        for x in 0..MAP_VERTS {
            let wx = vert_to_world(x);
            let wz = vert_to_world(z);
            let d = ((wx - cx).powi(2) + (wz - cz).powi(2)).sqrt();
            if d < radius {
                let t = (1.0 - d / radius).clamp(0.0, 1.0);
                let i = index(x, z);
                heights[i] = lerp(heights[i], target, t * t);
            }
        }
    }
}

fn sample_height(heights: &[f32], x: f32, z: f32) -> f32 {
    let u = ((x + HALF_WORLD) / WORLD_SIZE).clamp(0.0, 1.0) * MAP_CELLS as f32;
    let v = ((z + HALF_WORLD) / WORLD_SIZE).clamp(0.0, 1.0) * MAP_CELLS as f32;
    let x0 = u.floor() as usize;
    let z0 = v.floor() as usize;
    let x1 = (x0 + 1).min(MAP_CELLS);
    let z1 = (z0 + 1).min(MAP_CELLS);
    let tx = u - x0 as f32;
    let tz = v - z0 as f32;
    let a = heights[index(x0, z0)];
    let b = heights[index(x1, z0)];
    let c = heights[index(x0, z1)];
    let d = heights[index(x1, z1)];
    lerp(lerp(a, b, tx), lerp(c, d, tx), tz)
}

fn vert_to_world(i: usize) -> f32 {
    -HALF_WORLD + (i as f32 / MAP_CELLS as f32) * WORLD_SIZE
}

fn index(x: usize, z: usize) -> usize {
    z * MAP_VERTS + x
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_seed_same_map() {
        assert_eq!(generate_map(7), generate_map(7));
        assert_ne!(generate_map(7).heights, generate_map(8).heights);
    }

    #[test]
    fn generated_puzzles_are_solvable() {
        for seed in 1..40 {
            let map = generate_map(seed);
            assert!(puzzle_is_solvable(&map), "seed {seed} produced an unsolvable map");
            assert_eq!(map.id, format!("random:dune:{seed}"));
        }
    }

    #[test]
    fn spawn_and_gate_share_the_courtyard_route() {
        let map = generate_map(11);
        assert!(map.on_courtyard(map.spawns[0].x, map.spawns[0].z));
        assert!(map.gate.z < map.spawns[0].z);
        assert!(map.cave_entry.z < map.gate.z);
    }
}
