use crate::input::PlayerInput;
use crate::player::LocalPlayer;
use crate::session::Session;
use crate::world::{
    CrateBody, Gate, Plate, PlateBeacon, PlateConduit, PlateGlow, PlatePad, SealGlow, SealNode,
    Sunshard,
};
use bevy::{ecs::system::SystemParam, prelude::*};
use bevy_rapier3d::prelude::Collider;

fn horiz_dist(a: Vec3, b: Vec3) -> f32 {
    Vec2::new(a.x - b.x, a.z - b.z).length()
}

fn within_plate(pos: Vec3, plate_pos: Vec3, max_horiz: f32) -> bool {
    horiz_dist(pos, plate_pos) < max_horiz && (pos.y - plate_pos.y).abs() < 2.2
}

#[derive(SystemParam)]
pub struct PuzzleQueries<'w, 's> {
    players: Query<'w, 's, &'static Transform, With<LocalPlayer>>,
    crates: Query<
        'w,
        's,
        &'static Transform,
        (With<CrateBody>, Without<LocalPlayer>, Without<Plate>),
    >,
    plates: Query<
        'w,
        's,
        (&'static Transform, &'static mut Plate),
        (Without<LocalPlayer>, Without<CrateBody>),
    >,
    shards: Query<
        'w,
        's,
        (Entity, &'static Transform, &'static Sunshard, &'static mut Visibility),
        (Without<LocalPlayer>, Without<Gate>),
    >,
    seals: Query<
        'w,
        's,
        (&'static Transform, &'static SealNode),
        (Without<LocalPlayer>, Without<Sunshard>),
    >,
    gates: Query<'w, 's, (Entity, &'static mut Visibility), (With<Gate>, Without<Sunshard>)>,
}

fn update_plates(queries: &mut PuzzleQueries<'_, '_>) -> [bool; 2] {
    let mut lit = [false; 2];
    for (plate_tf, mut plate) in &mut queries.plates {
        let by_player = queries
            .players
            .iter()
            .any(|p| within_plate(p.translation, plate_tf.translation, 1.35));
        let by_crate = queries
            .crates
            .iter()
            .any(|c| within_plate(c.translation, plate_tf.translation, 1.55));
        plate.lit = by_player || by_crate;
        if let Some(slot) = lit.get_mut(plate.index) {
            *slot = plate.lit;
        }
    }
    lit
}

fn collect_shards(
    commands: &mut Commands,
    session: &mut Session,
    player_pos: Vec3,
    shards: &mut Query<
        (Entity, &Transform, &Sunshard, &mut Visibility),
        (Without<LocalPlayer>, Without<Gate>),
    >,
) {
    for (entity, tf, shard, mut vis) in shards {
        if session.shards.get(shard.index).copied().unwrap_or(false) {
            *vis = Visibility::Hidden;
            continue;
        }
        if player_pos.distance(tf.translation) < 1.3 {
            if let Some(slot) = session.shards.get_mut(shard.index) {
                *slot = true;
            }
            *vis = Visibility::Hidden;
            commands.entity(entity).remove::<Sunshard>();
        }
    }
}

fn interact_seals(
    session: &mut Session,
    player_pos: Vec3,
    seals: &Query<(&Transform, &SealNode), (Without<LocalPlayer>, Without<Sunshard>)>,
) {
    for (tf, seal) in seals {
        if player_pos.distance(tf.translation) >= 1.6 {
            continue;
        }
        if seal.order == session.next_seal {
            session.next_seal += 1;
            session.seals_done = session.next_seal;
            session.hint = format!("Seal {} answers.", seal.order + 1);
        } else if seal.order > session.next_seal {
            session.next_seal = 0;
            session.seals_done = 0;
            session.hint = "The seals reset. Listen for the order.".into();
        }
    }
}

pub fn tick_puzzles(
    mut commands: Commands,
    mut session: ResMut<Session>,
    input: Res<PlayerInput>,
    mut queries: PuzzleQueries,
) {
    let lit = update_plates(&mut queries);
    if lit[0] && lit[1] && !session.gate_open {
        session.gate_open = true;
        session.hint = "The sietch gate opens. Follow the sunshards into the cave.".into();
    }

    if let Ok(player) = queries.players.single() {
        let player_pos = player.translation;
        collect_shards(&mut commands, &mut session, player_pos, &mut queries.shards);
        if input.interact_just_pressed {
            interact_seals(&mut session, player_pos, &queries.seals);
        }
    }

    if session.gate_open {
        for (entity, mut vis) in &mut queries.gates {
            *vis = Visibility::Hidden;
            commands.entity(entity).remove::<Collider>();
        }
    }

    let shards_done = session.shard_count() >= session.map.shards.len().saturating_sub(1);
    if session.gate_open && session.seals_done >= 3 && shards_done && !session.won {
        session.won = true;
        session.hint = "The sietch yields. Walk toward the peak, or press R for new dunes.".into();
    }
}

#[derive(SystemParam)]
pub struct PuzzleVisualQueries<'w, 's> {
    plates: Query<'w, 's, &'static Plate>,
    plate_glows: Query<'w, 's, (&'static PlateGlow, &'static MeshMaterial3d<StandardMaterial>)>,
    plate_conduits: Query<'w, 's, (&'static PlateConduit, &'static MeshMaterial3d<StandardMaterial>)>,
    plate_pads: Query<'w, 's, (&'static PlatePad, &'static mut Transform), Without<PlateBeacon>>,
    plate_beacons: Query<
        'w,
        's,
        (&'static PlateBeacon, &'static mut Transform, &'static mut Visibility),
        Without<PlatePad>,
    >,
    seal_glows: Query<'w, 's, (&'static SealGlow, &'static MeshMaterial3d<StandardMaterial>)>,
}

fn set_glow(
    materials: &mut Assets<StandardMaterial>,
    handle: &Handle<StandardMaterial>,
    base_color: Color,
    emissive: LinearRgba,
) {
    if let Some(mut mat) = materials.get_mut(handle) {
        mat.base_color = base_color;
        mat.emissive = emissive;
    }
}

fn update_plate_glows(
    lit: [bool; 2],
    pulse: f32,
    queries: &PuzzleVisualQueries<'_, '_>,
    materials: &mut Assets<StandardMaterial>,
) {
    for (glow, mat_handle) in &queries.plate_glows {
        let is_lit = lit.get(glow.index).copied().unwrap_or(false);
        let (base, emissive) = if is_lit {
            (Color::srgb(1.0, 0.92, 0.45), LinearRgba::new(3.4, 2.3, 0.55, 1.0))
        } else {
            (
                Color::srgb(0.28, 0.86, 0.98),
                LinearRgba::new(0.45 * pulse, 1.9 * pulse, 2.6 * pulse, 1.0),
            )
        };
        set_glow(materials, &mat_handle.0, base, emissive);
    }

    for (conduit, mat_handle) in &queries.plate_conduits {
        let is_lit = lit.get(conduit.index).copied().unwrap_or(false);
        let (base, emissive) = if is_lit {
            (Color::srgb(1.0, 0.9, 0.45), LinearRgba::new(3.0, 2.0, 0.45, 1.0))
        } else {
            (
                Color::srgb(0.25, 0.56, 0.66),
                LinearRgba::new(0.15, 0.55 * pulse, 0.78 * pulse, 1.0),
            )
        };
        set_glow(materials, &mat_handle.0, base, emissive);
    }
}

fn update_plate_motion(lit: [bool; 2], t: f32, dt: f32, queries: &mut PuzzleVisualQueries<'_, '_>) {
    for (pad, mut tf) in &mut queries.plate_pads {
        let target_y = if lit.get(pad.index).copied().unwrap_or(false) {
            0.26
        } else {
            0.35
        };
        tf.translation.y += (target_y - tf.translation.y) * (14.0 * dt).min(1.0);
    }

    for (beacon, mut tf, mut vis) in &mut queries.plate_beacons {
        if lit.get(beacon.index).copied().unwrap_or(false) {
            *vis = Visibility::Hidden;
            continue;
        }
        *vis = Visibility::Visible;
        tf.translation.y = 1.05 + (t * 2.6 + beacon.index as f32).sin() * 0.14;
        tf.rotation = Quat::from_rotation_y(t * 0.9 + beacon.index as f32);
        tf.scale = Vec3::splat(0.92 + 0.08 * (t * 3.4).sin());
    }
}

fn update_seal_glows(
    next_seal: u8,
    queries: &PuzzleVisualQueries<'_, '_>,
    materials: &mut Assets<StandardMaterial>,
) {
    for (glow, mat_handle) in &queries.seal_glows {
        let (base, emissive) = if glow.order < next_seal {
            (Color::srgb(0.55, 0.92, 1.0), LinearRgba::new(0.6, 2.2, 3.0, 1.0))
        } else {
            (Color::srgb(0.45, 0.55, 0.65), LinearRgba::new(0.18, 0.25, 0.32, 1.0))
        };
        set_glow(materials, &mat_handle.0, base, emissive);
    }
}

pub fn animate_puzzle_visuals(
    time: Res<Time>,
    session: Res<Session>,
    mut queries: PuzzleVisualQueries,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let t = time.elapsed_secs();
    let dt = time.delta_secs().min(0.05);

    let mut lit = [false; 2];
    for plate in &queries.plates {
        if let Some(slot) = lit.get_mut(plate.index) {
            *slot = plate.lit;
        }
    }

    let pulse = 0.75 + 0.25 * (t * 3.4).sin();
    update_plate_glows(lit, pulse, &queries, &mut materials);
    update_plate_motion(lit, t, dt, &mut queries);
    update_seal_glows(session.next_seal, &queries, &mut materials);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cli::Cli;
    use bevy::time::TimeUpdateStrategy;
    use std::time::Duration;

    #[test]
    fn puzzle_systems_have_no_query_conflicts_and_update_plate_state() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .init_resource::<Assets<StandardMaterial>>()
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .insert_resource(Session::from_cli(&Cli { seed: 7 }))
            .init_resource::<PlayerInput>()
            .add_systems(Update, (tick_puzzles, animate_puzzle_visuals).chain());

        let plate_entity = app
            .world_mut()
            .spawn((Plate { index: 0, lit: false }, Transform::from_xyz(-5.0, 2.4, 8.0)))
            .id();
        let beacon_entity = app
            .world_mut()
            .spawn((
                PlateBeacon { index: 0 },
                Transform::from_xyz(0.0, 1.05, 0.0),
                Visibility::Visible,
            ))
            .id();

        app.update();
        assert!(!app.world().get::<Plate>(plate_entity).unwrap().lit);
        assert_eq!(
            *app.world().get::<Visibility>(beacon_entity).unwrap(),
            Visibility::Visible
        );

        // Place a crate onto the plate -> plate lights up and empty-socket beacon hides.
        app.world_mut()
            .spawn((CrateBody, Transform::from_xyz(-5.0, 3.2, 8.0)));
        app.update();

        assert!(app.world().get::<Plate>(plate_entity).unwrap().lit);
        assert_eq!(
            *app.world().get::<Visibility>(beacon_entity).unwrap(),
            Visibility::Hidden
        );
    }
}
