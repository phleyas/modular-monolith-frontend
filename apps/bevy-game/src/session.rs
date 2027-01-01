use crate::cli::Cli;
use crate::mapgen::{generate_map, MapDef};
use bevy::prelude::*;

#[derive(Resource)]
pub struct Session {
    pub map: MapDef,
    pub shards: Vec<bool>,
    pub seals_done: u8,
    pub next_seal: u8,
    pub gate_open: bool,
    pub won: bool,
    pub tremor: f32,
    pub hint: String,
}

impl Session {
    pub fn from_cli(cli: &Cli) -> Self {
        let map = generate_map(cli.seed);
        let shards = vec![false; map.shards.len()];
        Self {
            map,
            shards,
            seals_done: 0,
            next_seal: 0,
            gate_open: false,
            won: false,
            tremor: 0.0,
            hint: "The peak waits beyond the dunes. Carry crates onto both plates.".into(),
        }
    }

    pub fn rebuild(&mut self, seed: u32) {
        self.map = generate_map(seed);
        self.shards = vec![false; self.map.shards.len()];
        self.seals_done = 0;
        self.next_seal = 0;
        self.gate_open = false;
        self.won = false;
        self.tremor = 0.0;
        self.hint = format!("New dunes from seed {seed}.");
    }

    pub fn shard_count(&self) -> usize {
        self.shards.iter().filter(|got| **got).count()
    }
}

#[derive(Component)]
pub struct WorldPiece;
