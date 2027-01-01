use crate::input::PlayerInput;
use crate::player::LocalPlayer;
use crate::session::Session;
use crate::world::{
    CrateBody, Gate, Plate, PlateBeacon, PlateConduit, PlateGlow, PlatePad, SealGlow, SealNode,
    Sunshard,
};
use bevy::prelude::*;
use bevy_rapier3d::prelude::Collider;

fn horiz_dist(a: Vec3, b: Vec3) -> f32 {
    Vec2::new(a.x - b.x, a.z - b.z).length()
}

#[allow(clippy::too_many_arguments)]
pub fn tick_puzzles(
    mut commands: Commands,
    mut session: ResMut<Session>,
    players: Query<&Transform, With<LocalPlayer>>,
    crates: Query<&Transform, (With<CrateBody>, Without<LocalPlayer>, Without<Plate>)>,
    mut plates: Query<(&Transform, &mut Plate), (Without<LocalPlayer>, Without<CrateBody>)>,
    mut shards: Query<
        (Entity, &Transform, &Sunshard, &mut Visibility),
        (Without<LocalPlayer>, Without<Gate>),
    >,
    seals: Query<(&Transform, &SealNode), (Without<LocalPlayer>, Without<Sunshard>)>,
    mut gates: Query<(Entity, &mut Visibility), (With<Gate>, Without<Sunshard>)>,
    input: Res<PlayerInput>,
) {
    for (plate_tf, mut plate) in &mut plates {
        let mut lit = false;
        for player in &players {
            if horiz_dist(player.translation, plate_tf.translation) < 1.35
                && (player.translation.y - plate_tf.translation.y).abs() < 2.2
            {
                lit = true;
            }
        }
        for crate_tf in &crates {
            if horiz_dist(crate_tf.translation, plate_tf.translation) < 1.55
                && (crate_tf.translation.y - plate_tf.translation.y).abs() < 2.2
            {
                lit = true;
            }
        }
        plate.lit = lit;
    }

    let mut lit = [false; 2];
    for (_, plate) in plates.iter() {
        if let Some(slot) = lit.get_mut(plate.index) {
            *slot = plate.lit;
        }
    }

    let both = lit[0] && lit[1];
    if both && !session.gate_open {
        session.gate_open = true;
        session.hint = "The sietch gate opens. Follow the sunshards into the cave.".into();
    }

    if let Ok(player) = players.single() {
        for (entity, tf, shard, mut vis) in &mut shards {
            if session.shards.get(shard.index).copied().unwrap_or(false) {
                *vis = Visibility::Hidden;
                continue;
            }
            if player.translation.distance(tf.translation) < 1.3 {
                if let Some(slot) = session.shards.get_mut(shard.index) {
                    *slot = true;
                }
                *vis = Visibility::Hidden;
                commands.entity(entity).remove::<Sunshard>();
            }
        }

        if input.interact_just_pressed {
            for (tf, seal) in &seals {
                if player.translation.distance(tf.translation) < 1.6 {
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
        }
    }

    for (entity, mut vis) in &mut gates {
        if session.gate_open {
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

#[allow(clippy::too_many_arguments)]
pub fn animate_puzzle_visuals(
    time: Res<Time>,
    session: Res<Session>,
    plates: Query<&Plate>,
    plate_glows: Query<(&PlateGlow, &MeshMaterial3d<StandardMaterial>)>,
    plate_conduits: Query<(&PlateConduit, &MeshMaterial3d<StandardMaterial>)>,
    mut plate_pads: Query<(&PlatePad, &mut Transform), Without<PlateBeacon>>,
    mut plate_beacons: Query<(&PlateBeacon, &mut Transform, &mut Visibility), Without<PlatePad>>,
    seal_glows: Query<(&SealGlow, &MeshMaterial3d<StandardMaterial>)>,
    mut materials: ResMut<Assets<StandardMaterial>>,
) {
    let t = time.elapsed_secs();
    let dt = time.delta_secs().min(0.05);

    let mut lit = [false; 2];
    for plate in &plates {
        if let Some(slot) = lit.get_mut(plate.index) {
            *slot = plate.lit;
        }
    }

    let pulse = 0.75 + 0.25 * (t * 3.4).sin();
    for (glow, mat_handle) in &plate_glows {
        let is_lit = lit.get(glow.index).copied().unwrap_or(false);
        if let Some(mut mat) = materials.get_mut(&mat_handle.0) {
            if is_lit {
                mat.base_color = Color::srgb(1.0, 0.92, 0.45);
                mat.emissive = LinearRgba::new(3.4, 2.3, 0.55, 1.0);
            } else {
                mat.base_color = Color::srgb(0.28, 0.86, 0.98);
                mat.emissive = LinearRgba::new(0.45 * pulse, 1.9 * pulse, 2.6 * pulse, 1.0);
            }
        }
    }

    for (conduit, mat_handle) in &plate_conduits {
        let is_lit = lit.get(conduit.index).copied().unwrap_or(false);
        if let Some(mut mat) = materials.get_mut(&mat_handle.0) {
            if is_lit {
                mat.base_color = Color::srgb(1.0, 0.9, 0.45);
                mat.emissive = LinearRgba::new(3.0, 2.0, 0.45, 1.0);
            } else {
                mat.base_color = Color::srgb(0.25, 0.56, 0.66);
                mat.emissive = LinearRgba::new(0.15, 0.55 * pulse, 0.78 * pulse, 1.0);
            }
        }
    }

    for (pad, mut tf) in &mut plate_pads {
        let is_lit = lit.get(pad.index).copied().unwrap_or(false);
        let target_y = if is_lit { 0.26 } else { 0.35 };
        tf.translation.y += (target_y - tf.translation.y) * (14.0 * dt).min(1.0);
    }

    for (beacon, mut tf, mut vis) in &mut plate_beacons {
        let is_lit = lit.get(beacon.index).copied().unwrap_or(false);
        if is_lit {
            *vis = Visibility::Hidden;
        } else {
            *vis = Visibility::Visible;
            tf.translation.y = 1.05 + (t * 2.6 + beacon.index as f32).sin() * 0.14;
            tf.rotation = Quat::from_rotation_y(t * 0.9 + beacon.index as f32);
            let s = 0.92 + 0.08 * (t * 3.4).sin();
            tf.scale = Vec3::splat(s);
        }
    }

    for (glow, mat_handle) in &seal_glows {
        let active = glow.order < session.next_seal;
        if let Some(mut mat) = materials.get_mut(&mat_handle.0) {
            if active {
                mat.base_color = Color::srgb(0.55, 0.92, 1.0);
                mat.emissive = LinearRgba::new(0.6, 2.2, 3.0, 1.0);
            } else {
                mat.base_color = Color::srgb(0.45, 0.55, 0.65);
                mat.emissive = LinearRgba::new(0.18, 0.25, 0.32, 1.0);
            }
        }
    }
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
