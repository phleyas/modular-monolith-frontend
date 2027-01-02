use crate::assets::GameTextures;
use crate::camera::FollowCam;
use crate::input::PlayerInput;
use crate::session::{Session, WorldPiece};
use crate::toon::{outline_material, painted};
use crate::world::{CrateBody, Plate, TerrainGround};
use bevy::{ecs::system::SystemParam, prelude::*};
use bevy_rapier3d::prelude::*;
use std::f32::consts::PI;

const CAPSULE_HALF_HEIGHT: f32 = 0.45;
const CAPSULE_RADIUS: f32 = 0.38;
const CAPSULE_REST_HEIGHT: f32 = CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS + 0.01;
const WALK_SPEED: f32 = 6.4;
const SPRINT_SPEED: f32 = 9.8;
const SLIDE_MULTIPLIER: f32 = 1.55;
const GROUND_ACCEL: f32 = 34.0;
const GROUND_DECEL: f32 = 30.0;
const AIR_ACCEL: f32 = 16.0;
const AIR_DECEL: f32 = 6.0;
const JUMP_SPEED: f32 = 8.8;
const GRAVITY: f32 = 22.0;
const GLIDE_MAX_FALL: f32 = -3.2;
const COYOTE_TIME: f32 = 0.13;
const JUMP_BUFFER_TIME: f32 = 0.13;
const LEDGE_MANTLE_DURATION: f32 = 0.30;
const LEDGE_COOLDOWN: f32 = 0.32;

#[derive(Component)]
pub struct LocalPlayer;

#[derive(Component, Default)]
pub struct Hero {
    pub vy: f32,
    pub vel_xz: Vec2,
    pub yaw: f32,
    pub target_yaw: f32,
    pub turn_rate: f32,
    pub grounded: bool,
    pub sliding: bool,
    pub gliding: bool,
    pub coyote_timer: f32,
    pub jump_buffer: f32,
    pub air_time: f32,
    pub ledge_cooldown: f32,
    pub stride_phase: f32,
    pub squash: f32,
}

#[derive(Component, Debug, Clone)]
pub struct LedgeGrab {
    pub hang_pos: Vec3,
    pub stand_pos: Vec3,
    pub wall_yaw: f32,
    pub wall_normal: Vec3,
    pub climb_progress: Option<f32>,
    pub climb_start: Vec3,
}

#[derive(Component)]
pub struct HeroVisual;

#[derive(Component)]
pub struct HeroHead;

#[derive(Component)]
pub struct HeroCloak;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum LimbKind {
    LeftArm,
    RightArm,
    LeftLeg,
    RightLeg,
}

#[derive(Component)]
pub struct HeroLimb {
    pub kind: LimbKind,
}

#[derive(Component)]
pub struct Holding(pub Entity);

pub fn hero_yaw_for_dir(dir: Vec3) -> f32 {
    (-dir.x).atan2(-dir.z)
}

fn shortest_angle_diff(from: f32, to: f32) -> f32 {
    (to - from + PI).rem_euclid(2.0 * PI) - PI
}

pub fn spawn_heroes(
    mut commands: Commands,
    session: &Session,
    textures: &GameTextures,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
    existing: &Query<Entity, With<LocalPlayer>>,
) {
    for entity in existing.iter() {
        commands.entity(entity).despawn();
    }
    let suit = std_mats.add(painted(Color::WHITE, Some(textures.stillsuit.clone())));
    let cloak = std_mats.add(painted(Color::WHITE, Some(textures.cloak.clone())));
    let cloak_inner = std_mats.add(painted(Color::srgb(0.45, 0.14, 0.08), None));
    let brass = std_mats.add(painted(Color::srgb(0.86, 0.67, 0.28), None));
    let shadow_face = std_mats.add(StandardMaterial {
        base_color: Color::srgb(0.08, 0.06, 0.07),
        perceptual_roughness: 1.0,
        metallic: 0.0,
        ..default()
    });
    let eye_glow = std_mats.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.92, 0.65),
        emissive: LinearRgba::new(3.2, 2.3, 0.8, 1.0),
        unlit: true,
        ..default()
    });
    let boots = std_mats.add(painted(Color::srgb(0.24, 0.18, 0.14), None));
    let ink = std_mats.add(outline_material());
    let spawn = Vec3::new(
        session.map.spawns[0].x,
        session.map.spawns[0].y,
        session.map.spawns[0].z,
    );
    let local = spawn_hero(
        &mut commands,
        spawn,
        HeroMaterials {
            suit,
            cloak,
            cloak_inner,
            brass,
            shadow_face,
            eye_glow,
            boots,
            ink,
        },
        meshes,
    );
    crate::wander::spawn_scarf(&mut commands, local, spawn, meshes, std_mats, textures);
}

struct HeroMaterials {
    suit: Handle<StandardMaterial>,
    cloak: Handle<StandardMaterial>,
    cloak_inner: Handle<StandardMaterial>,
    brass: Handle<StandardMaterial>,
    shadow_face: Handle<StandardMaterial>,
    eye_glow: Handle<StandardMaterial>,
    boots: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
}

fn spawn_hero(
    commands: &mut Commands,
    spawn: Vec3,
    mats: HeroMaterials,
    meshes: &mut Assets<Mesh>,
) -> Entity {
    let mut entity = commands.spawn((
        WorldPiece,
        Transform::from_translation(spawn),
        Visibility::Visible,
        Hero::default(),
    ));
    entity.insert((
        LocalPlayer,
        RigidBody::KinematicPositionBased,
        Collider::capsule_y(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS),
        KinematicCharacterController {
            slide: true,
            max_slope_climb_angle: 60.0_f32.to_radians(),
            min_slope_slide_angle: 55.0_f32.to_radians(),
            autostep: Some(CharacterAutostep {
                max_height: CharacterLength::Absolute(0.45),
                min_width: CharacterLength::Absolute(0.25),
                include_dynamic_bodies: true,
            }),
            snap_to_ground: Some(CharacterLength::Absolute(0.65)),
            apply_impulse_to_dynamic_bodies: true,
            ..default()
        },
    ));
    entity.with_children(|root| {
        root.spawn((
            HeroVisual,
            Transform::IDENTITY,
            Visibility::Visible,
        ))
        .with_children(|body| {
            // Stillsuit inner torso + toon ink outline
            body.spawn((
                Mesh3d(meshes.add(Capsule3d::new(0.23, 0.44))),
                MeshMaterial3d(mats.suit.clone()),
                Transform::from_xyz(0.0, 0.08, 0.0),
            ));
            body.spawn((
                Mesh3d(meshes.add(Capsule3d::new(0.255, 0.46))),
                MeshMaterial3d(mats.ink.clone()),
                Transform::from_xyz(0.0, 0.08, 0.0),
            ));

            // Waist sash & brass clasp
            body.spawn((
                Mesh3d(meshes.add(Cylinder::new(0.28, 0.1))),
                MeshMaterial3d(mats.cloak_inner.clone()),
                Transform::from_xyz(0.0, -0.1, 0.0),
            ));
            body.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.14, 0.11, 0.08))),
                MeshMaterial3d(mats.brass.clone()),
                Transform::from_xyz(0.0, -0.1, -0.26),
            ));

            // Stillsuit desert water-pack on the back (+Z is behind the character)
            body.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.26, 0.34, 0.14))),
                MeshMaterial3d(mats.suit.clone()),
                Transform::from_xyz(0.0, 0.14, 0.27),
            ));
            body.spawn((
                Mesh3d(meshes.add(Cuboid::new(0.295, 0.375, 0.17))),
                MeshMaterial3d(mats.ink.clone()),
                Transform::from_xyz(0.0, 0.14, 0.27),
            ));
            for side in [-0.11_f32, 0.11] {
                body.spawn((
                    Mesh3d(meshes.add(Cylinder::new(0.045, 0.26))),
                    MeshMaterial3d(mats.brass.clone()),
                    Transform::from_xyz(side, 0.16, 0.32),
                ));
            }

            // Flared desert cloak & shoulder mantle
            body.spawn((
                HeroCloak,
                Transform::from_xyz(0.0, 0.38, 0.0),
                Visibility::Visible,
            ))
            .with_children(|cloak_root| {
                cloak_root.spawn((
                    Mesh3d(meshes.add(ConicalFrustum {
                        radius_top: 0.23,
                        radius_bottom: 0.46,
                        height: 0.88,
                    })),
                    MeshMaterial3d(mats.cloak.clone()),
                    Transform::from_xyz(0.0, -0.44, 0.02),
                ));
                cloak_root.spawn((
                    Mesh3d(meshes.add(ConicalFrustum {
                        radius_top: 0.255,
                        radius_bottom: 0.49,
                        height: 0.91,
                    })),
                    MeshMaterial3d(mats.ink.clone()),
                    Transform::from_xyz(0.0, -0.44, 0.02),
                ));
                // Shoulder capelet
                cloak_root.spawn((
                    Mesh3d(meshes.add(ConicalFrustum {
                        radius_top: 0.19,
                        radius_bottom: 0.41,
                        height: 0.24,
                    })),
                    MeshMaterial3d(mats.cloak.clone()),
                    Transform::from_xyz(0.0, -0.04, 0.0),
                ));
                cloak_root.spawn((
                    Mesh3d(meshes.add(ConicalFrustum {
                        radius_top: 0.215,
                        radius_bottom: 0.44,
                        height: 0.265,
                    })),
                    MeshMaterial3d(mats.ink.clone()),
                    Transform::from_xyz(0.0, -0.04, 0.0),
                ));
                // Gold collar ring
                cloak_root.spawn((
                    Mesh3d(meshes.add(Torus::new(0.032, 0.2))),
                    MeshMaterial3d(mats.brass.clone()),
                    Transform::from_xyz(0.0, 0.08, 0.0),
                ));
            });

            // Hooded head with shadowed face, breather mask, and glowing eyes (facing -Z)
            body.spawn((
                HeroHead,
                Transform::from_xyz(0.0, 0.64, 0.0),
                Visibility::Visible,
            ))
            .with_children(|head| {
                // Shadowed face core
                head.spawn((
                    Mesh3d(meshes.add(Sphere::new(0.2))),
                    MeshMaterial3d(mats.shadow_face.clone()),
                    Transform::from_xyz(0.0, 0.0, -0.03),
                ));
                // Desert breather / face wrap
                head.spawn((
                    Mesh3d(meshes.add(Capsule3d::new(0.085, 0.14))),
                    MeshMaterial3d(mats.suit.clone()),
                    Transform::from_xyz(0.0, -0.08, -0.15)
                        .with_rotation(Quat::from_rotation_z(PI * 0.5)),
                ));
                // Glowing eyes
                for side in [-0.07_f32, 0.07] {
                    head.spawn((
                        Mesh3d(meshes.add(Sphere::new(0.033))),
                        MeshMaterial3d(mats.eye_glow.clone()),
                        Transform::from_xyz(side, 0.02, -0.21),
                    ));
                }
                // Hood dome & pointed trailing crest
                head.spawn((
                    Mesh3d(meshes.add(Sphere::new(0.265))),
                    MeshMaterial3d(mats.cloak.clone()),
                    Transform::from_xyz(0.0, 0.02, 0.045),
                ));
                head.spawn((
                    Mesh3d(meshes.add(Sphere::new(0.29))),
                    MeshMaterial3d(mats.ink.clone()),
                    Transform::from_xyz(0.0, 0.02, 0.045),
                ));
                head.spawn((
                    Mesh3d(meshes.add(Cone::new(0.2, 0.34))),
                    MeshMaterial3d(mats.cloak.clone()),
                    Transform::from_xyz(0.0, 0.15, 0.15)
                        .with_rotation(Quat::from_rotation_x(-0.62)),
                ));
                head.spawn((
                    Mesh3d(meshes.add(Cone::new(0.225, 0.37))),
                    MeshMaterial3d(mats.ink.clone()),
                    Transform::from_xyz(0.0, 0.15, 0.15)
                        .with_rotation(Quat::from_rotation_x(-0.62)),
                ));
            });

            // Articulated arms (pivoted at shoulders)
            for (kind, side) in [(LimbKind::LeftArm, -0.33_f32), (LimbKind::RightArm, 0.33)] {
                body.spawn((
                    HeroLimb { kind },
                    Transform::from_xyz(side, 0.28, 0.0),
                    Visibility::Visible,
                ))
                .with_children(|arm| {
                    arm.spawn((
                        Mesh3d(meshes.add(Capsule3d::new(0.08, 0.28))),
                        MeshMaterial3d(mats.cloak.clone()),
                        Transform::from_xyz(0.0, -0.18, 0.0),
                    ));
                    arm.spawn((
                        Mesh3d(meshes.add(Capsule3d::new(0.1, 0.3))),
                        MeshMaterial3d(mats.ink.clone()),
                        Transform::from_xyz(0.0, -0.18, 0.0),
                    ));
                    arm.spawn((
                        Mesh3d(meshes.add(Sphere::new(0.075))),
                        MeshMaterial3d(mats.boots.clone()),
                        Transform::from_xyz(0.0, -0.38, -0.02),
                    ));
                });
            }

            // Articulated legs & desert boots (pivoted at hips)
            for (kind, side) in [(LimbKind::LeftLeg, -0.14_f32), (LimbKind::RightLeg, 0.14)] {
                body.spawn((
                    HeroLimb { kind },
                    Transform::from_xyz(side, -0.26, 0.0),
                    Visibility::Visible,
                ))
                .with_children(|leg| {
                    leg.spawn((
                        Mesh3d(meshes.add(Capsule3d::new(0.085, 0.32))),
                        MeshMaterial3d(mats.suit.clone()),
                        Transform::from_xyz(0.0, -0.24, 0.0),
                    ));
                    leg.spawn((
                        Mesh3d(meshes.add(Capsule3d::new(0.105, 0.34))),
                        MeshMaterial3d(mats.ink.clone()),
                        Transform::from_xyz(0.0, -0.24, 0.0),
                    ));
                    leg.spawn((
                        Mesh3d(meshes.add(Cuboid::new(0.15, 0.13, 0.24))),
                        MeshMaterial3d(mats.boots.clone()),
                        Transform::from_xyz(0.0, -0.5, -0.04),
                    ));
                    leg.spawn((
                        Mesh3d(meshes.add(Cuboid::new(0.18, 0.16, 0.27))),
                        MeshMaterial3d(mats.ink.clone()),
                        Transform::from_xyz(0.0, -0.5, -0.04),
                    ));
                });
            }
        });
    });
    entity.id()
}

fn detect_ledge(
    rapier: &RapierContext<'_>,
    player_entity: Entity,
    terrain_entities: &[Entity],
    pos: Vec3,
    probe_dir: Vec3,
) -> Option<LedgeGrab> {
    let dir = Vec3::new(probe_dir.x, 0.0, probe_dir.z).normalize_or_zero();
    if dir == Vec3::ZERO {
        return None;
    }
    let filter = QueryFilter::only_fixed().exclude_collider(player_entity);

    // 1. Cast forward at upper-chest (and fallback waist) height to find a climbable structure wall.
    // Ignore TerrainGround so dune triangles are never mistaken for grab-able ledges.
    let wall_hit = [0.45_f32, 0.12]
        .into_iter()
        .find_map(|y_off| {
            rapier
                .cast_ray_and_get_normal(pos + Vec3::Y * y_off, dir, 0.85, true, filter)
                .filter(|(hit_entity, hit)| {
                    !terrain_entities.contains(hit_entity) && hit.normal.y.abs() <= 0.35
                })
                .map(|(_, hit)| hit)
        })?;
    let wall_normal = Vec3::new(wall_hit.normal.x, 0.0, wall_hit.normal.z).normalize_or_zero();
    if wall_normal == Vec3::ZERO {
        return None;
    }
    let inward = -wall_normal;

    // 2. Cast straight down slightly past the wall face to locate a walkable top ledge.
    let top_origin = wall_hit.point + inward * 0.34 + Vec3::Y * 1.25;
    let (top_entity, top_hit) =
        rapier.cast_ray_and_get_normal(top_origin, Vec3::NEG_Y, 1.35, true, filter)?;
    if terrain_entities.contains(&top_entity) || top_hit.time_of_impact < 0.05 || top_hit.normal.y < 0.72 {
        return None;
    }

    let dy = top_hit.point.y - pos.y;
    if !(0.2..=1.35).contains(&dy) {
        return None;
    }

    // 3. Ensure enough headroom above the ledge to stand.
    if rapier
        .cast_ray_and_get_normal(top_hit.point + Vec3::Y * 0.08, Vec3::Y, 1.65, true, filter)
        .is_some()
    {
        return None;
    }

    let hang_pos = Vec3::new(wall_hit.point.x, top_hit.point.y - 0.62, wall_hit.point.z)
        + wall_normal * (CAPSULE_RADIUS + 0.08);
    if hang_pos.distance(pos) > 1.25 {
        return None;
    }
    let stand_pos = Vec3::new(
        top_hit.point.x,
        top_hit.point.y + CAPSULE_REST_HEIGHT + 0.04,
        top_hit.point.z,
    ) + inward * 0.14;
    let wall_yaw = hero_yaw_for_dir(inward);

    Some(LedgeGrab {
        hang_pos,
        stand_pos,
        wall_yaw,
        wall_normal,
        climb_progress: None,
        climb_start: hang_pos,
    })
}

#[derive(SystemParam)]
pub struct PlayerMoveEnv<'w, 's> {
    time: Res<'w, Time>,
    input: Res<'w, PlayerInput>,
    session: Res<'w, Session>,
    rapier_context: ReadRapierContext<'w, 's>,
    terrain_query: Query<'w, 's, Entity, With<TerrainGround>>,
}

struct PlanarMove {
    dir: Vec3,
    mag: f32,
}

fn compute_planar_move(move_in: Vec2, cam: &FollowCam) -> PlanarMove {
    let mag = move_in.length().min(1.0);
    if mag <= 0.0 {
        return PlanarMove {
            dir: Vec3::ZERO,
            mag: 0.0,
        };
    }
    let dir = (cam.forward_xz() * move_in.y + cam.right_xz() * move_in.x).normalize_or_zero();
    PlanarMove { dir, mag }
}

struct MoveFrame<'a> {
    entity: Entity,
    pos: Vec3,
    terrain_here: f32,
    planar: PlanarMove,
    carrying: bool,
    dt: f32,
    input: &'a PlayerInput,
    session: &'a Session,
}

fn step_ledge_mantle(
    commands: &mut Commands,
    transform: &mut Transform,
    hero: &mut Hero,
    grab: &mut LedgeGrab,
    frame: &MoveFrame<'_>,
) {
    let Some(progress) = grab.climb_progress.as_mut() else {
        return;
    };
    *progress = (*progress + frame.dt / LEDGE_MANTLE_DURATION).min(1.0);
    let p = *progress;
    let top_edge = Vec3::new(grab.climb_start.x, grab.stand_pos.y, grab.climb_start.z);
    let (from, to, u) = if p < 0.55 {
        (grab.climb_start, top_edge, p / 0.55)
    } else {
        (top_edge, grab.stand_pos, (p - 0.55) / 0.45)
    };
    let ease = u * u * (3.0 - 2.0 * u);
    transform.translation = from.lerp(to, ease);

    if p >= 1.0 {
        transform.translation = grab.stand_pos;
        hero.grounded = true;
        hero.coyote_timer = COYOTE_TIME;
        hero.ledge_cooldown = LEDGE_COOLDOWN;
        hero.squash = 0.14;
        commands.entity(frame.entity).remove::<LedgeGrab>();
    }
}

fn step_ledge_hang(
    commands: &mut Commands,
    transform: &mut Transform,
    hero: &mut Hero,
    grab: &mut LedgeGrab,
    frame: &MoveFrame<'_>,
) {
    transform.translation = transform
        .translation
        .lerp(grab.hang_pos, (18.0 * frame.dt).min(1.0));
    let push_into_wall = if frame.planar.mag > 0.2 {
        frame.planar.dir.dot(-grab.wall_normal)
    } else {
        0.0
    };
    if frame.input.jump_just_pressed || push_into_wall > 0.45 {
        grab.climb_start = transform.translation;
        grab.climb_progress = Some(0.0);
        hero.squash = -0.14;
    } else if push_into_wall < -0.45 || frame.input.interact_just_pressed {
        hero.ledge_cooldown = LEDGE_COOLDOWN;
        hero.vel_xz = Vec2::new(grab.wall_normal.x, grab.wall_normal.z) * 2.2;
        hero.vy = -1.2;
        commands.entity(frame.entity).remove::<LedgeGrab>();
    }
}

fn step_active_ledge(
    commands: &mut Commands,
    transform: &mut Transform,
    hero: &mut Hero,
    controller: &mut KinematicCharacterController,
    grab: &mut LedgeGrab,
    frame: &MoveFrame<'_>,
) {
    hero.grounded = false;
    hero.sliding = false;
    hero.gliding = false;
    hero.vy = 0.0;
    hero.vel_xz = Vec2::ZERO;
    hero.turn_rate = 0.0;
    hero.yaw = grab.wall_yaw;
    hero.target_yaw = grab.wall_yaw;
    hero.squash += (0.0 - hero.squash) * (12.0 * frame.dt).min(1.0);
    controller.translation = None;

    if grab.climb_progress.is_some() {
        step_ledge_mantle(commands, transform, hero, grab, frame);
    } else {
        step_ledge_hang(commands, transform, hero, grab, frame);
    }
}

fn update_ground_and_jump(
    hero: &mut Hero,
    output: Option<&KinematicCharacterControllerOutput>,
    frame: &MoveFrame<'_>,
) -> bool {
    let was_grounded = hero.grounded;
    let on_surface = match output {
        Some(out) => out.grounded,
        None => frame.pos.y <= frame.terrain_here + CAPSULE_REST_HEIGHT + 0.08,
    };
    hero.grounded = on_surface && hero.vy <= 0.05;

    if hero.grounded {
        if !was_grounded && hero.vy < -2.5 {
            hero.squash = (-hero.vy * 0.025).clamp(0.1, 0.28);
        }
        hero.vy = 0.0;
        hero.air_time = 0.0;
        hero.coyote_timer = COYOTE_TIME;
    } else {
        hero.air_time += frame.dt;
        hero.coyote_timer = (hero.coyote_timer - frame.dt).max(0.0);
    }

    hero.jump_buffer = if frame.input.jump_just_pressed {
        JUMP_BUFFER_TIME
    } else {
        (hero.jump_buffer - frame.dt).max(0.0)
    };

    if hero.jump_buffer > 0.0 && hero.coyote_timer > 0.0 {
        hero.vy = JUMP_SPEED;
        hero.grounded = false;
        hero.air_time = 0.08;
        hero.coyote_timer = 0.0;
        hero.jump_buffer = 0.0;
        hero.squash = -0.22;
    }
    was_grounded
}

fn try_start_ledge_grab(
    commands: &mut Commands,
    env: &PlayerMoveEnv<'_, '_>,
    hero: &mut Hero,
    controller: &mut KinematicCharacterController,
    frame: &MoveFrame<'_>,
) -> bool {
    if hero.grounded
        || hero.air_time < 0.08
        || frame.carrying
        || hero.ledge_cooldown > 0.0
        || hero.vy > 3.5
    {
        return false;
    }
    let Ok(rapier) = env.rapier_context.single() else {
        return false;
    };
    let probe_dir = if frame.planar.mag > 0.15 {
        frame.planar.dir
    } else {
        Vec3::new(-hero.yaw.sin(), 0.0, -hero.yaw.cos())
    };
    let terrain_entities: Vec<Entity> = env.terrain_query.iter().collect();
    let Some(grab) = detect_ledge(
        &rapier,
        frame.entity,
        &terrain_entities,
        frame.pos,
        probe_dir,
    ) else {
        return false;
    };
    hero.yaw = grab.wall_yaw;
    hero.target_yaw = grab.wall_yaw;
    hero.vy = 0.0;
    hero.vel_xz = Vec2::ZERO;
    hero.gliding = false;
    hero.squash = 0.12;
    controller.translation = None;
    commands.entity(frame.entity).insert(grab);
    true
}

fn update_planar_velocity(hero: &mut Hero, frame: &MoveFrame<'_>) -> Vec3 {
    let prev_yaw = hero.yaw;
    let turn_speed = if hero.grounded { 14.0 } else { 7.5 };
    hero.yaw += shortest_angle_diff(hero.yaw, hero.target_yaw) * (turn_speed * frame.dt).min(1.0);
    hero.turn_rate = if frame.dt > 0.0 {
        shortest_angle_diff(prev_yaw, hero.yaw) / frame.dt
    } else {
        0.0
    };

    let mut max_speed = if frame.input.sprint_pressed {
        SPRINT_SPEED
    } else {
        WALK_SPEED
    };
    if frame.carrying {
        max_speed *= 0.82;
    }

    let near_sand = (frame.pos.y - (frame.terrain_here + CAPSULE_REST_HEIGHT)).abs() < 0.35;
    let ahead = frame.pos + frame.planar.dir * 1.4;
    let downhill = frame.session.map.height_at(ahead.x, ahead.z) + 0.22 < frame.terrain_here;
    hero.sliding = hero.grounded && near_sand && frame.planar.mag > 0.45 && downhill;
    if hero.sliding {
        max_speed *= SLIDE_MULTIPLIER;
    }

    let target_vel = Vec2::new(frame.planar.dir.x, frame.planar.dir.z) * (max_speed * frame.planar.mag);
    let rate = match (hero.grounded, frame.planar.mag > 0.0) {
        (true, true) => GROUND_ACCEL,
        (true, false) => GROUND_DECEL,
        (false, true) => AIR_ACCEL,
        (false, false) => AIR_DECEL,
    };
    let delta_vel = target_vel - hero.vel_xz;
    let max_delta = rate * frame.dt;
    hero.vel_xz = if delta_vel.length() <= max_delta {
        target_vel
    } else {
        hero.vel_xz + delta_vel.normalize_or_zero() * max_delta
    };
    Vec3::new(hero.vel_xz.x * frame.dt, 0.0, hero.vel_xz.y * frame.dt)
}

fn update_vertical_lift(
    hero: &mut Hero,
    step: Vec3,
    was_grounded: bool,
    frame: &MoveFrame<'_>,
) -> f32 {
    hero.gliding = false;
    if !hero.grounded {
        let gravity_scale = if hero.vy > 3.5 && !frame.input.jump_pressed {
            1.75
        } else {
            1.0
        };
        hero.vy -= GRAVITY * gravity_scale * frame.dt;
        if hero.vy < 0.0 && frame.input.jump_pressed && !frame.carrying {
            hero.vy = hero.vy.max(GLIDE_MAX_FALL);
            hero.gliding = true;
        }
    }

    let mut lift = if hero.grounded {
        0.0
    } else {
        hero.vy * frame.dt
    };
    let next_terrain = frame
        .session
        .map
        .height_at(frame.pos.x + step.x, frame.pos.z + step.z);
    let safety_floor = next_terrain + CAPSULE_REST_HEIGHT - 0.45;
    if hero.vy <= 0.0 && frame.pos.y + lift < safety_floor {
        if !was_grounded && hero.vy < -2.5 {
            hero.squash = (-hero.vy * 0.025).clamp(0.1, 0.28);
        }
        lift = (next_terrain + CAPSULE_REST_HEIGHT) - frame.pos.y;
        hero.vy = 0.0;
        hero.grounded = true;
        hero.coyote_timer = COYOTE_TIME;
    }
    lift
}

pub fn move_local_player(
    mut commands: Commands,
    env: PlayerMoveEnv,
    camera: Query<&FollowCam>,
    mut player: Query<
        (
            Entity,
            &mut Transform,
            &mut Hero,
            &mut KinematicCharacterController,
            Option<&KinematicCharacterControllerOutput>,
            Option<&Holding>,
            Option<&mut LedgeGrab>,
        ),
        With<LocalPlayer>,
    >,
) {
    let Ok((player_entity, mut transform, mut hero, mut controller, output, holding, ledge)) =
        player.single_mut()
    else {
        return;
    };
    let Ok(cam) = camera.single() else {
        return;
    };
    let dt = env.time.delta_secs().min(0.05);
    hero.ledge_cooldown = (hero.ledge_cooldown - dt).max(0.0);

    let pos = transform.translation;
    let frame = MoveFrame {
        entity: player_entity,
        pos,
        terrain_here: env.session.map.height_at(pos.x, pos.z),
        planar: compute_planar_move(env.input.move_vec, cam),
        carrying: holding.is_some(),
        dt,
        input: &env.input,
        session: &env.session,
    };

    if let Some(mut grab) = ledge {
        step_active_ledge(
            &mut commands,
            &mut transform,
            &mut hero,
            &mut controller,
            &mut grab,
            &frame,
        );
        return;
    }

    let was_grounded = update_ground_and_jump(&mut hero, output, &frame);
    if frame.planar.mag > 0.0 {
        hero.target_yaw = hero_yaw_for_dir(frame.planar.dir);
    }

    if try_start_ledge_grab(&mut commands, &env, &mut hero, &mut controller, &frame) {
        return;
    }

    let step = update_planar_velocity(&mut hero, &frame);
    let lift = update_vertical_lift(&mut hero, step, was_grounded, &frame);

    let speed = hero.vel_xz.length();
    if hero.grounded && !hero.sliding && speed > 0.25 {
        hero.stride_phase = (hero.stride_phase + dt * (5.0 + speed * 0.95)) % (2.0 * PI);
    }
    hero.squash += (0.0 - hero.squash) * (12.0 * dt).min(1.0);
    controller.translation = Some(Vec3::new(step.x, lift, step.z));
}

pub fn face_hero(mut query: Query<(&Hero, &mut Transform), With<LocalPlayer>>) {
    for (hero, mut transform) in &mut query {
        transform.rotation = Quat::from_rotation_y(hero.yaw);
    }
}

struct HeroAnimContext {
    t: f32,
    speed: f32,
    run_blend: f32,
    stride: f32,
    bounce: f32,
    on_ledge: bool,
    climb_p: Option<f32>,
    carrying: bool,
}

fn animate_visual_root(tf: &mut Transform, hero: &Hero, ctx: &HeroAnimContext) {
    let bob = if ctx.on_ledge {
        (ctx.t * 2.8).sin() * 0.025
    } else if hero.sliding {
        -0.08
    } else if !hero.grounded {
        0.0
    } else if ctx.speed > 0.3 {
        ctx.bounce.abs() * 0.065 * ctx.run_blend.min(1.0)
    } else {
        (ctx.t * 2.2).sin() * 0.018
    };

    let pitch = if let Some(p) = ctx.climb_p {
        -0.42 * (p * PI).sin()
    } else if ctx.on_ledge {
        -0.08
    } else if hero.sliding {
        0.18
    } else if hero.gliding {
        -0.22
    } else if !hero.grounded {
        (-hero.vy * 0.025).clamp(-0.22, 0.16)
    } else {
        -0.14 * ctx.run_blend
    };

    let bank = (hero.turn_rate * 0.045).clamp(-0.22, 0.22);
    let sxz = 1.0 + hero.squash * 0.45;
    let sy = (1.0 - hero.squash * 0.65).clamp(0.75, 1.25);

    tf.translation = Vec3::new(0.0, bob - hero.squash * 0.18, 0.0);
    tf.rotation = Quat::from_euler(EulerRot::YXZ, 0.0, pitch, bank);
    tf.scale = Vec3::new(sxz, sy, sxz);
}

fn animate_head_part(tf: &mut Transform, hero: &Hero, ctx: &HeroAnimContext) {
    let look_nod = if ctx.on_ledge {
        0.28
    } else if hero.gliding {
        0.14
    } else if hero.sliding {
        -0.08
    } else {
        (ctx.t * 2.2).sin() * 0.025
    };
    let look_yaw = (hero.turn_rate * 0.06).clamp(-0.28, 0.28);
    tf.rotation = Quat::from_euler(EulerRot::YXZ, look_yaw, look_nod, 0.0);
}

fn animate_cloak_part(tf: &mut Transform, hero: &Hero, ctx: &HeroAnimContext) {
    let sway = if ctx.on_ledge {
        0.14 + (ctx.t * 3.0).sin() * 0.04
    } else if hero.gliding {
        0.34 + (ctx.t * 8.0).sin() * 0.06
    } else if hero.sliding {
        0.28
    } else {
        0.06 + ctx.run_blend * 0.14 + (ctx.t * 3.4).sin() * 0.03
    };
    let flare = if hero.gliding {
        1.18
    } else {
        1.0 + ctx.run_blend * 0.05
    };
    tf.rotation = Quat::from_euler(
        EulerRot::YXZ,
        0.0,
        sway,
        (-hero.turn_rate * 0.04).clamp(-0.2, 0.2),
    );
    tf.scale = Vec3::new(flare, 1.0, flare);
}

fn arm_rotation(sign: f32, hero: &Hero, ctx: &HeroAnimContext) -> Quat {
    if let Some(p) = ctx.climb_p {
        return Quat::from_euler(EulerRot::YXZ, 0.0, 2.75 - p * 1.9, -sign * 0.2);
    }
    if ctx.on_ledge {
        return Quat::from_euler(EulerRot::YXZ, 0.0, 2.78, -sign * 0.18);
    }
    if ctx.carrying {
        return Quat::from_euler(EulerRot::YXZ, -sign * 0.18, 1.28, -sign * 0.12);
    }
    if hero.gliding {
        return Quat::from_euler(EulerRot::YXZ, 0.0, 0.35, -sign * 0.95);
    }
    if hero.sliding {
        return Quat::from_euler(EulerRot::YXZ, 0.0, -0.35, -sign * 0.55);
    }
    if !hero.grounded {
        return Quat::from_euler(EulerRot::YXZ, 0.0, 0.45, -sign * 0.42);
    }
    let swing = -ctx.stride * sign * 0.65 * ctx.run_blend.min(1.0);
    let rest_out = -sign * (0.1 + 0.04 * ctx.run_blend.min(1.0));
    Quat::from_euler(EulerRot::YXZ, 0.0, swing, rest_out)
}

fn leg_rotation(is_left: bool, hero: &Hero, ctx: &HeroAnimContext) -> Quat {
    let sign = if is_left { 1.0 } else { -1.0 };
    if let Some(p) = ctx.climb_p {
        return Quat::from_rotation_x(0.35 + (p * PI).sin() * 0.75 * sign);
    }
    if ctx.on_ledge {
        let base = if is_left { 0.28 } else { -0.12 };
        return Quat::from_rotation_x(base + (ctx.t * 2.5 + sign).sin() * 0.05);
    }
    if hero.sliding {
        return Quat::from_rotation_x(if is_left { 0.38 } else { -0.28 });
    }
    if !hero.grounded {
        return Quat::from_rotation_x(if hero.gliding { -0.25 } else { 0.35 * sign });
    }
    Quat::from_rotation_x(ctx.stride * sign * 0.72 * ctx.run_blend.min(1.0))
}

pub fn animate_hero(
    time: Res<Time>,
    hero_query: Query<(&Hero, Option<&Holding>, Option<&LedgeGrab>), With<LocalPlayer>>,
    mut visual: Query<
        &mut Transform,
        (
            With<HeroVisual>,
            Without<HeroHead>,
            Without<HeroCloak>,
            Without<HeroLimb>,
        ),
    >,
    mut head: Query<
        &mut Transform,
        (
            With<HeroHead>,
            Without<HeroVisual>,
            Without<HeroCloak>,
            Without<HeroLimb>,
        ),
    >,
    mut cloak: Query<
        &mut Transform,
        (
            With<HeroCloak>,
            Without<HeroVisual>,
            Without<HeroHead>,
            Without<HeroLimb>,
        ),
    >,
    mut limbs: Query<
        (&HeroLimb, &mut Transform),
        (Without<HeroVisual>, Without<HeroHead>, Without<HeroCloak>),
    >,
) {
    let Ok((hero, holding, ledge)) = hero_query.single() else {
        return;
    };
    let speed = hero.vel_xz.length();
    let ctx = HeroAnimContext {
        t: time.elapsed_secs(),
        speed,
        run_blend: (speed / WALK_SPEED).clamp(0.0, 1.35),
        stride: hero.stride_phase.sin(),
        bounce: (hero.stride_phase * 2.0).sin(),
        on_ledge: ledge.is_some(),
        climb_p: ledge.and_then(|g| g.climb_progress),
        carrying: holding.is_some(),
    };

    if let Ok(mut tf) = visual.single_mut() {
        animate_visual_root(&mut tf, hero, &ctx);
    }
    if let Ok(mut tf) = head.single_mut() {
        animate_head_part(&mut tf, hero, &ctx);
    }
    if let Ok(mut tf) = cloak.single_mut() {
        animate_cloak_part(&mut tf, hero, &ctx);
    }
    for (limb, mut tf) in &mut limbs {
        tf.rotation = match limb.kind {
            LimbKind::LeftArm => arm_rotation(1.0, hero, &ctx),
            LimbKind::RightArm => arm_rotation(-1.0, hero, &ctx),
            LimbKind::LeftLeg => leg_rotation(true, hero, &ctx),
            LimbKind::RightLeg => leg_rotation(false, hero, &ctx),
        };
    }
}

pub fn grab_crates(
    input: Res<PlayerInput>,
    mut commands: Commands,
    player: Query<(Entity, &Transform, Option<&Holding>), With<LocalPlayer>>,
    plates: Query<&Transform, (With<Plate>, Without<LocalPlayer>, Without<CrateBody>)>,
    mut crates: ParamSet<(
        Query<(Entity, &Transform), (With<CrateBody>, Without<LocalPlayer>)>,
        Query<(&mut RigidBody, &mut Transform, &mut Velocity), (With<CrateBody>, Without<LocalPlayer>)>,
    )>,
) {
    let Ok((player_entity, player_tf, holding)) = player.single() else {
        return;
    };
    let player_pos = player_tf.translation;
    let player_forward = player_tf.forward().as_vec3();
    if !input.interact_just_pressed {
        if let Some(Holding(crate_entity)) = holding
            && let Ok((_, mut tf, _)) = crates.p1().get_mut(*crate_entity)
        {
            tf.translation = player_pos + player_forward * 1.15 + Vec3::Y * 0.32;
            tf.rotation = player_tf.rotation;
        }
        return;
    }
    if let Some(Holding(crate_entity)) = holding {
        commands.entity(player_entity).remove::<Holding>();
        commands.entity(*crate_entity).remove::<crate::world::HeldBy>();
        let mut drop_pos = player_pos + player_forward * 1.35 + Vec3::Y * 0.1;
        // Gently center the crate into the cube socket when dropped near a platform.
        for plate_tf in &plates {
            let horiz = Vec2::new(drop_pos.x - plate_tf.translation.x, drop_pos.z - plate_tf.translation.z).length();
            if horiz < 1.85 {
                drop_pos = Vec3::new(plate_tf.translation.x, plate_tf.translation.y + 0.88, plate_tf.translation.z);
                break;
            }
        }
        if let Ok((mut body, mut tf, mut vel)) = crates.p1().get_mut(*crate_entity) {
            *body = RigidBody::Dynamic;
            tf.translation = drop_pos;
            tf.rotation = Quat::IDENTITY;
            *vel = Velocity::zero();
        }
        return;
    }
    let mut best = None;
    for (entity, tf) in &crates.p0() {
        let dist = tf.translation.distance(player_pos);
        if dist < 2.2 && best.map(|(_, d)| dist < d).unwrap_or(true) {
            best = Some((entity, dist));
        }
    }
    if let Some((entity, _)) = best {
        commands.entity(player_entity).insert(Holding(entity));
        commands.entity(entity).insert(crate::world::HeldBy);
        if let Ok((mut body, _, mut vel)) = crates.p1().get_mut(entity) {
            *body = RigidBody::KinematicPositionBased;
            *vel = Velocity::zero();
        }
    }
}

pub fn worm_and_tremor(
    mut commands: Commands,
    time: Res<Time>,
    input: Res<PlayerInput>,
    mut session: ResMut<Session>,
    mut player: Query<(Entity, &mut Transform, &mut Hero, Option<&LedgeGrab>), With<LocalPlayer>>,
) {
    let Ok((entity, mut transform, mut hero, ledge)) = player.single_mut() else {
        return;
    };
    let dt = time.delta_secs().min(0.05);
    let pos = transform.translation;
    let on_sand = hero.grounded && ledge.is_none() && !session.map.on_safe_ground(pos.x, pos.y, pos.z);
    let speed = hero.vel_xz.length();
    let noisy_sprint = input.sprint_pressed && speed > WALK_SPEED * 1.05;

    if on_sand && noisy_sprint {
        session.tremor = (session.tremor + dt * 0.22).min(1.0);
    } else {
        let decay = if !on_sand || speed < 0.5 { 0.35 } else { 0.12 };
        session.tremor = (session.tremor - dt * decay).max(0.0);
    }

    if session.tremor >= 1.0 {
        let spawn = Vec3::new(
            session.map.spawns[0].x,
            session.map.spawns[0].y,
            session.map.spawns[0].z,
        );
        transform.translation = spawn;
        hero.vel_xz = Vec2::ZERO;
        hero.vy = 0.0;
        commands.entity(entity).remove::<LedgeGrab>();
        session.tremor = 0.0;
        session.hint = "The sandworm heard your sprint! Walk quietly on sand or climb onto rock.".into();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cli::Cli;
    use bevy::time::TimeUpdateStrategy;
    use std::time::Duration;

    #[test]
    fn hero_yaw_aligns_transform_forward_with_movement_direction() {
        for dir in [
            Vec3::NEG_Z,
            Vec3::Z,
            Vec3::X,
            Vec3::NEG_X,
            Vec3::new(1.0, 0.0, -1.0).normalize(),
        ] {
            let yaw = hero_yaw_for_dir(dir);
            let tf = Transform::from_rotation(Quat::from_rotation_y(yaw));
            let forward = tf.forward().as_vec3();
            assert!(
                forward.dot(dir) > 0.999,
                "expected forward {forward:?} to match {dir:?} for yaw {yaw}"
            );
        }
    }

    #[test]
    fn coyote_time_allows_jump_shortly_after_leaving_ground_and_glide_caps_fall() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .insert_resource(Session::from_cli(&Cli { seed: 3 }))
            .init_resource::<PlayerInput>()
            .add_systems(Update, move_local_player);

        app.world_mut().spawn(FollowCam {
            yaw: 0.0,
            pitch: -0.18,
        });
        let spawn = app.world().resource::<Session>().map.spawns[0];
        let player = app
            .world_mut()
            .spawn((
                LocalPlayer,
                Hero {
                    grounded: false,
                    coyote_timer: 0.08,
                    ..default()
                },
                Transform::from_xyz(spawn.x, spawn.y + 4.0, spawn.z),
                KinematicCharacterController::default(),
            ))
            .id();

        app.update();

        // Press jump while still inside coyote window.
        {
            let mut input = app.world_mut().resource_mut::<PlayerInput>();
            input.jump_just_pressed = true;
            input.jump_pressed = true;
        }
        app.update();

        let hero = app.world().get::<Hero>(player).unwrap();
        assert!(hero.vy > 7.0, "coyote jump should launch upward");

        // Fast-forward into falling while holding jump -> glide caps descent.
        {
            let mut input = app.world_mut().resource_mut::<PlayerInput>();
            input.jump_just_pressed = false;
            input.jump_pressed = true;
            let mut hero_mut = app.world_mut().get_mut::<Hero>(player).unwrap();
            hero_mut.vy = -12.0;
        }
        app.update();

        let hero = app.world().get::<Hero>(player).unwrap();
        assert!(hero.gliding, "holding jump while falling should glide");
        assert!(
            hero.vy >= GLIDE_MAX_FALL - 1e-4,
            "glide should cap fall velocity, got {}",
            hero.vy
        );
    }

    #[test]
    fn walking_uphill_and_downhill_on_heightfield_slope_stays_grounded_without_bouncing() {
        use crate::mapgen::{MAP_VERTS, WORLD_SIZE};
        use crate::world::rapier_heights;

        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            bevy::transform::TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::default(),
        ))
        .init_resource::<Assets<Mesh>>()
        .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
        .insert_resource(Session::from_cli(&Cli { seed: 7 }))
        .init_resource::<PlayerInput>()
        .add_systems(Update, move_local_player);

        let heights = app.world().resource::<Session>().map.heights.clone();
        app.world_mut().spawn((
            Transform::IDENTITY,
            RigidBody::Fixed,
            Collider::heightfield_with_flags(
                rapier_heights(&heights),
                MAP_VERTS,
                MAP_VERTS,
                Vec3::new(WORLD_SIZE, 1.0, WORLD_SIZE),
                HeightFieldFlags::FIX_INTERNAL_EDGES,
            ),
        ));

        app.world_mut().spawn(FollowCam {
            yaw: 0.0,
            pitch: -0.18,
        });

        // Start on a sloped dune area outside the flat courtyard.
        let start_x = 24.0;
        let start_z = 24.0;
        let start_y = app.world().resource::<Session>().map.height_at(start_x, start_z) + CAPSULE_REST_HEIGHT;
        let player = app
            .world_mut()
            .spawn((
                LocalPlayer,
                Hero {
                    grounded: true,
                    ..default()
                },
                Transform::from_xyz(start_x, start_y, start_z),
                RigidBody::KinematicPositionBased,
                Collider::capsule_y(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS),
                KinematicCharacterController {
                    slide: true,
                    max_slope_climb_angle: 60.0_f32.to_radians(),
                    min_slope_slide_angle: 55.0_f32.to_radians(),
                    autostep: Some(CharacterAutostep {
                        max_height: CharacterLength::Absolute(0.45),
                        min_width: CharacterLength::Absolute(0.25),
                        include_dynamic_bodies: true,
                    }),
                    snap_to_ground: Some(CharacterLength::Absolute(0.65)),
                    apply_impulse_to_dynamic_bodies: true,
                    ..default()
                },
            ))
            .id();

        // Settle for a few ticks.
        for _ in 0..5 {
            app.update();
        }

        // Walk forward across slopes (uphill and downhill over dunes).
        app.world_mut().resource_mut::<PlayerInput>().move_vec = Vec2::new(0.0, 1.0);
        let mut ungrounded_frames = 0_u32;
        let mut max_surface_error = 0.0_f32;
        for _ in 0..120 {
            app.update();
            let tf = app.world().get::<Transform>(player).unwrap();
            let hero = app.world().get::<Hero>(player).unwrap();
            if !hero.grounded {
                ungrounded_frames += 1;
            }
            let expected_y = app
                .world()
                .resource::<Session>()
                .map
                .height_at(tf.translation.x, tf.translation.z)
                + CAPSULE_REST_HEIGHT;
            max_surface_error = max_surface_error.max((tf.translation.y - expected_y).abs());
        }

        let end_tf = app.world().get::<Transform>(player).unwrap();
        assert!(
            (start_z - end_tf.translation.z) > 6.0,
            "player should traverse dunes smoothly without snagging, moved {}m",
            start_z - end_tf.translation.z
        );
        assert!(
            ungrounded_frames <= 3,
            "player should stay grounded across slopes, had {ungrounded_frames} ungrounded frames"
        );
        assert!(
            max_surface_error < 0.25,
            "player should stay flush with slope without bouncing, max error was {max_surface_error}"
        );
    }

    #[test]
    fn airborne_player_grabs_rock_ledge_and_mantles_onto_top() {
        let mut app = App::new();
        app.add_plugins((
            MinimalPlugins,
            bevy::transform::TransformPlugin,
            RapierPhysicsPlugin::<NoUserData>::default(),
        ))
        .init_resource::<Assets<Mesh>>()
        .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
        .insert_resource(Session::from_cli(&Cli { seed: 7 }))
        .init_resource::<PlayerInput>()
        .add_systems(Update, move_local_player);

        // Fixed ledge block sitting on the courtyard: z in [-2.0, 0.0], top at y = base_y + 3.0.
        let base_y = app.world().resource::<Session>().map.courtyard_y;
        let ledge_top_y = base_y + 3.0;
        app.world_mut().spawn((
            Transform::from_xyz(0.0, base_y + 1.5, -1.0),
            RigidBody::Fixed,
            Collider::cuboid(2.0, 1.5, 1.0),
        ));

        app.world_mut().spawn(FollowCam {
            yaw: 0.0,
            pitch: -0.18,
        });

        // Let TransformPlugin + Rapier sync the fixed rock collider before spawning the airborne hero.
        app.update();
        app.update();

        // Player airborne facing -Z right next to the rock face, 0.75m below the ledge lip.
        let player = app
            .world_mut()
            .spawn((
                LocalPlayer,
                Hero {
                    grounded: false,
                    air_time: 0.15,
                    vy: 0.5,
                    yaw: 0.0,
                    target_yaw: 0.0,
                    ..default()
                },
                Transform::from_xyz(0.0, ledge_top_y - 0.75, 0.52),
                RigidBody::KinematicPositionBased,
                Collider::capsule_y(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS),
                KinematicCharacterController::default(),
            ))
            .id();

        // Push forward toward the rock lip to catch the ledge.
        app.world_mut().resource_mut::<PlayerInput>().move_vec = Vec2::new(0.0, 1.0);
        app.update();

        assert!(
            app.world().get::<LedgeGrab>(player).is_some(),
            "airborne hero near ledge lip should grab the ledge"
        );

        // Press jump to mantle onto the top of the ledge.
        {
            let mut input = app.world_mut().resource_mut::<PlayerInput>();
            input.move_vec = Vec2::ZERO;
            input.jump_just_pressed = true;
            input.jump_pressed = true;
        }
        app.update();
        app.world_mut()
            .resource_mut::<PlayerInput>()
            .jump_just_pressed = false;

        for _ in 0..30 {
            app.update();
        }

        assert!(
            app.world().get::<LedgeGrab>(player).is_none(),
            "hero should finish mantling and release LedgeGrab"
        );
        let tf = app.world().get::<Transform>(player).unwrap();
        assert!(
            tf.translation.y > ledge_top_y + 0.7,
            "hero should be standing on top of the y={ledge_top_y} ledge, got y={}",
            tf.translation.y
        );
        assert!(
            tf.translation.z < -0.1,
            "hero should have vaulted forward onto the ledge, got z={}",
            tf.translation.z
        );
    }

    #[test]
    fn walking_on_open_sand_never_teleports_player_back_to_spawn() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .insert_resource(Session::from_cli(&Cli { seed: 7 }))
            .init_resource::<PlayerInput>()
            .add_systems(Update, worm_and_tremor);

        let sand_pos = Vec3::new(30.0, 4.0, 20.0);
        let player = app
            .world_mut()
            .spawn((
                LocalPlayer,
                Hero {
                    grounded: true,
                    vel_xz: Vec2::new(WALK_SPEED, 0.0),
                    ..default()
                },
                Transform::from_translation(sand_pos),
            ))
            .id();

        // Simulate 10+ seconds of walking normally across open dunes.
        for _ in 0..700 {
            app.update();
        }

        let tf = app.world().get::<Transform>(player).unwrap();
        assert_eq!(
            tf.translation, sand_pos,
            "walking quietly on open sand must not teleport the player"
        );
        assert!(app.world().resource::<Session>().tremor < 0.01);
    }

    #[test]
    fn animate_hero_raises_arms_when_carrying_crate() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .add_systems(Update, animate_hero);

        let crate_entity = app.world_mut().spawn_empty().id();
        app.world_mut()
            .spawn((LocalPlayer, Hero::default(), Holding(crate_entity)));
        let arm = app
            .world_mut()
            .spawn((
                HeroLimb {
                    kind: LimbKind::LeftArm,
                },
                Transform::IDENTITY,
            ))
            .id();

        app.update();

        let arm_tf = app.world().get::<Transform>(arm).unwrap();
        let down_dir = arm_tf.rotation * Vec3::NEG_Y;
        assert!(
            down_dir.z < -0.7,
            "carrying pose should raise arm forward (-Z), got {down_dir:?}"
        );
    }
}
