use crate::input::PlayerInput;
use crate::player::{Hero, LocalPlayer};
use crate::session::{Session, WorldPiece};
use crate::toon::{outline_material, painted};
use bevy::prelude::*;

const SCARF_NODES: usize = 10;
const SCARF_SEGMENT_LEN: f32 = 0.24;

#[derive(Component)]
pub struct ScarfNode {
    pub owner: Entity,
    pub index: usize,
}

#[derive(Component)]
pub struct ChirpRing {
    pub life: f32,
}

#[derive(Component)]
pub struct DistantPeak;

pub fn spawn_peak(
    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
) {
    let mut peak_main = painted(Color::srgb(0.68, 0.44, 0.34), None);
    peak_main.fog_enabled = true;
    let peak_main = std_mats.add(peak_main);

    let mut peak_ridge = painted(Color::srgb(0.84, 0.58, 0.38), None);
    peak_ridge.fog_enabled = true;
    let peak_ridge = std_mats.add(peak_ridge);

    let beacon = std_mats.add(StandardMaterial {
        base_color: Color::srgba(1.0, 0.92, 0.65, 0.72),
        emissive: LinearRgba::new(4.2, 2.8, 1.0, 1.0),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        fog_enabled: false,
        ..default()
    });

    // Sculpted distant split-spire desert mountain range + warm golden beacon column.
    commands
        .spawn((
            WorldPiece,
            DistantPeak,
            Transform::from_xyz(0.0, 0.0, -135.0),
            Visibility::Visible,
            bevy::camera::visibility::NoFrustumCulling,
        ))
        .with_children(|peak| {
            // Left and right twin spires forming a dramatic cleft
            peak.spawn((
                Mesh3d(meshes.add(Cone::new(26.0, 68.0))),
                MeshMaterial3d(peak_main.clone()),
                Transform::from_xyz(-11.0, 32.0, 0.0).with_rotation(Quat::from_rotation_z(-0.08)),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            peak.spawn((
                Mesh3d(meshes.add(Cone::new(24.0, 62.0))),
                MeshMaterial3d(peak_ridge.clone()),
                Transform::from_xyz(12.0, 29.0, 4.0).with_rotation(Quat::from_rotation_z(0.09)),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            // Broad flanking foothills
            peak.spawn((
                Mesh3d(meshes.add(Cone::new(42.0, 36.0))),
                MeshMaterial3d(peak_main),
                Transform::from_xyz(-38.0, 15.0, 10.0),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            peak.spawn((
                Mesh3d(meshes.add(Cone::new(40.0, 32.0))),
                MeshMaterial3d(peak_ridge),
                Transform::from_xyz(40.0, 13.0, 12.0),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            // Radiant golden light pillar rising from the cleft
            peak.spawn((
                Mesh3d(meshes.add(Cylinder::new(1.4, 95.0))),
                MeshMaterial3d(beacon),
                Transform::from_xyz(0.0, 64.0, 0.0),
                bevy::camera::visibility::NoFrustumCulling,
            ));
        });
}

pub fn spawn_scarf(
    commands: &mut Commands,
    owner: Entity,
    origin: Vec3,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
    textures: &crate::assets::GameTextures,
) {
    let cloth = textures.scarf.clone();
    let mut mat = painted(Color::WHITE, Some(cloth));
    mat.emissive = LinearRgba::new(0.22, 0.1, 0.03, 1.0);
    let mat = std_mats.add(mat);
    let ink = std_mats.add(outline_material());
    for index in 0..SCARF_NODES {
        let t = index as f32 / (SCARF_NODES - 1) as f32;
        let width = 0.34 - t * 0.16;
        let length = SCARF_SEGMENT_LEN * 1.18;
        commands
            .spawn((
                WorldPiece,
                ScarfNode { owner, index },
                Mesh3d(meshes.add(Cuboid::new(width, 0.04, length))),
                MeshMaterial3d(mat.clone()),
                Transform::from_translation(
                    origin + Vec3::new(0.0, 0.44, 0.28 + index as f32 * SCARF_SEGMENT_LEN),
                ),
            ))
            .with_children(|seg| {
                seg.spawn((
                    Mesh3d(meshes.add(Cuboid::new(width + 0.03, 0.06, length + 0.03))),
                    MeshMaterial3d(ink.clone()),
                    Transform::IDENTITY,
                ));
            });
    }
}

pub fn follow_scarves(
    time: Res<Time>,
    owners: Query<(&Transform, &Hero), Without<ScarfNode>>,
    mut nodes: Query<(Entity, &ScarfNode, &mut Transform)>,
) {
    let t = time.elapsed_secs();
    let dt = time.delta_secs().min(0.05);

    let mut chain: Vec<(Entity, Entity, usize, Vec3)> = nodes
        .iter()
        .map(|(entity, node, tf)| (entity, node.owner, node.index, tf.translation))
        .collect();
    chain.sort_by_key(|(_, _, index, _)| *index);

    let mut solved: Vec<(Entity, Vec3, Vec3)> = Vec::with_capacity(chain.len());

    for idx in 0..chain.len() {
        let (entity, owner_entity, index, pos) = chain[idx];
        let Ok((owner_tf, hero)) = owners.get(owner_entity) else {
            continue;
        };
        let back = -owner_tf.forward().as_vec3();
        let right = owner_tf.right().as_vec3();
        let speed = hero.vel_xz.length();
        let energy = (0.35 + speed * 0.12 + if hero.gliding { 0.8 } else { 0.0 }).clamp(0.35, 1.8);

        let anchor = owner_tf.translation + back * 0.26 + Vec3::Y * 0.44;
        if index == 0 {
            let new_pos = anchor;
            chain[idx].3 = new_pos;
            solved.push((entity, new_pos, back));
            continue;
        }

        let prev_pos = chain[..idx]
            .iter()
            .rev()
            .find(|(_, other_owner, other_idx, _)| *other_owner == owner_entity && *other_idx + 1 == index)
            .map(|(_, _, _, p)| *p)
            .unwrap_or(anchor);

        let wave_phase = t * (4.2 + speed * 0.45) - index as f32 * 0.75;
        let wind = (right * wave_phase.sin() * 0.22
            + Vec3::Y * ((wave_phase * 1.3).cos() * 0.12 + if hero.gliding { 0.28 } else { -0.05 })
            + back * (0.28 + speed * 0.06))
            * energy;

        let drifted = pos.lerp(prev_pos + back * SCARF_SEGMENT_LEN + wind, (11.0 * dt).min(1.0));
        let away = (drifted - prev_pos).normalize_or_zero();
        let dir = if away == Vec3::ZERO { back } else { away };
        let constrained = prev_pos + dir * SCARF_SEGMENT_LEN;

        chain[idx].3 = constrained;
        solved.push((entity, constrained, dir));
    }

    for (entity, pos, dir) in solved {
        if let Ok((_, _, mut tf)) = nodes.get_mut(entity) {
            tf.translation = pos;
            if dir.length_squared() > 1e-4 {
                tf.look_to(-dir, Vec3::Y);
            }
        }
    }
}

pub fn chirp(
    mut commands: Commands,
    input: Res<PlayerInput>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut materials: ResMut<Assets<StandardMaterial>>,
    player: Query<&Transform, With<LocalPlayer>>,
    mut session: ResMut<Session>,
) {
    if !input.call_just_pressed {
        return;
    }
    let Ok(tf) = player.single() else {
        return;
    };
    session.hint = "A call rides the wind.".into();
    commands.spawn((
        ChirpRing { life: 1.4 },
        Mesh3d(meshes.add(Torus::new(0.4, 0.55))),
        MeshMaterial3d(materials.add(StandardMaterial {
            base_color: Color::srgba(1.0, 0.82, 0.4, 0.7),
            emissive: LinearRgba::new(2.0, 1.4, 0.4, 1.0),
            unlit: true,
            alpha_mode: AlphaMode::Blend,
            ..default()
        })),
        Transform::from_translation(tf.translation + Vec3::Y * 0.4),
    ));
}

pub fn grow_chirps(
    time: Res<Time>,
    mut commands: Commands,
    mut rings: Query<(Entity, &mut ChirpRing, &mut Transform)>,
) {
    for (entity, mut ring, mut tf) in &mut rings {
        ring.life -= time.delta_secs();
        let grow = 1.0 + time.delta_secs() * 6.0;
        tf.scale *= grow;
        if ring.life <= 0.0 {
            commands.entity(entity).despawn();
        }
    }
}

