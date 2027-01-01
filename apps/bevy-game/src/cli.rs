use std::env;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Debug)]
pub struct Cli {
    pub seed: u32,
}

impl Cli {
    pub fn parse() -> Self {
        let mut seed = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u32)
            .unwrap_or(1);
        let mut args = env::args().skip(1);
        while let Some(arg) = args.next() {
            if arg == "--seed"
                && let Some(value) = args.next()
            {
                seed = value.parse().unwrap_or(seed);
            }
        }
        Self { seed }
    }
}
