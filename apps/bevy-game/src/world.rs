use crate::assets::GameTextures;
use crate::mapgen::{Landmark, LandmarkKind, MapDef, HALF_WORLD, MAP_CELLS, MAP_VERTS, WORLD_SIZE};
use crate::session::{Session, WorldPiece};
use crate::toon::{outline_material, painted};
use bevy::{
    asset::RenderAssetUsages,
    mesh::{Indices, PrimitiveTopology},
    prelude::*,
};
use bevy_rapier3d::prelude::*;
use std::f32::consts::{PI, TAU};

const HALF_SAFE: f32 = HALF_WORLD + 4.0;
pub const SUN_DIRECTION: Vec3 = Vec3::new(0.45, 0.38, -0.81);

fn xyz(spot: crate::mapgen::Spot) -> Vec3 {
    Vec3::new(spot.x, spot.y, spot.z)
}

pub fn rapier_heights(heights: &[f32]) -> Vec<f32> {
    let mut ordered = vec![0.0; heights.len()];
    for z in 0..MAP_VERTS {
        for x in 0..MAP_VERTS {
            // Rapier stores heightfields in column-major order: row advances Z, column advances X.
            ordered[x * MAP_VERTS + z] = heights[z * MAP_VERTS + x];
        }
    }
    ordered
}

#[derive(Component)]
pub struct Sunshard {
    pub index: usize,
}

#[derive(Component)]
pub struct ShardBillboard;

#[derive(Component)]
pub struct Plate {
    pub index: usize,
    pub lit: bool,
}

#[derive(Component)]
pub struct PlateGlow {
    pub index: usize,
}

#[derive(Component)]
pub struct PlatePad {
    pub index: usize,
}

#[derive(Component)]
pub struct PlateBeacon {
    pub index: usize,
}

#[derive(Component)]
pub struct PlateConduit {
    pub index: usize,
}

#[derive(Component)]
pub struct CrateBody;

#[derive(Component)]
pub struct HeldBy;

#[derive(Component)]
pub struct Gate;

#[derive(Component)]
pub struct SealNode {
    pub order: u8,
}

#[derive(Component)]
pub struct SealGlow {
    pub order: u8,
}

#[derive(Component)]
pub struct OutlineOf;

#[derive(Component)]
pub struct SkyDome;

#[derive(Component)]
pub struct TerrainGround;

#[derive(Component)]
pub struct WindBanner {
    pub phase: f32,
}

#[derive(Component)]
pub struct WindWisp {
    pub speed: f32,
    pub phase: f32,
    pub height_offset: f32,
}

pub fn spawn_world(
    mut commands: Commands,
    session: &Session,
    textures: &GameTextures,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
    existing: &Query<Entity, With<WorldPiece>>,
) {
    for entity in existing.iter() {
        commands.entity(entity).despawn();
    }

    let map = &session.map;

    // Lit, fog-enabled painterly sand so golden-hour directional sunlight & vertex colors sculpt the dunes.
    let mut sand_mat = painted(Color::WHITE, Some(textures.sand.clone()));
    sand_mat.perceptual_roughness = 0.92;
    sand_mat.reflectance = 0.14;
    let sand = std_mats.add(sand_mat);

    let mut horizon_sand_mat = painted(Color::srgb(0.95, 0.72, 0.45), Some(textures.sand.clone()));
    horizon_sand_mat.perceptual_roughness = 0.96;
    horizon_sand_mat.reflectance = 0.08;
    let horizon_sand = std_mats.add(horizon_sand_mat);

    let rock = std_mats.add(painted(Color::srgb(0.94, 0.80, 0.68), Some(textures.rock.clone())));
    let rock_dark = std_mats.add(painted(Color::srgb(0.68, 0.46, 0.34), Some(textures.rock.clone())));
    let sietch = std_mats.add(painted(Color::srgb(0.96, 0.86, 0.74), Some(textures.sietch.clone())));
    let sandstone = std_mats.add(painted(Color::srgb(0.86, 0.66, 0.46), None));
    let banner_cloth = std_mats.add(painted(Color::srgb(0.86, 0.24, 0.16), Some(textures.scarf.clone())));
    let wood_pole = std_mats.add(painted(Color::srgb(0.32, 0.20, 0.13), None));
    let glyph_gold = std_mats.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.86, 0.45),
        emissive: LinearRgba::new(2.0, 1.35, 0.35, 1.0),
        unlit: true,
        ..default()
    });
    let crate_mat = std_mats.add(painted(Color::WHITE, Some(textures.crate_tex.clone())));
    let shard_mat = std_mats.add(StandardMaterial {
        base_color: Color::WHITE,
        base_color_texture: Some(textures.shard.clone()),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        cull_mode: None,
        ..default()
    });
    let plate_mat = std_mats.add(painted(Color::WHITE, Some(textures.plate.clone())));
    let gate_mat = std_mats.add(painted(Color::WHITE, Some(textures.gate.clone())));
    let ink = std_mats.add(outline_material());

    // 3D Atmospheric desert sky dome + twin suns + distant split-spire beacon peak.
    spawn_sky_dome(&mut commands, meshes, std_mats);
    crate::wander::spawn_peak(&mut commands, meshes, std_mats);

    // Main playable sculpted dune terrain (mesh + Rapier heightfield collider).
    commands.spawn((
        WorldPiece,
        TerrainGround,
        Mesh3d(meshes.add(heightfield_mesh(map))),
        MeshMaterial3d(sand),
        Transform::IDENTITY,
        Visibility::Visible,
        bevy::camera::visibility::NoFrustumCulling,
        RigidBody::Fixed,
        Collider::heightfield_with_flags(
            rapier_heights(&map.heights),
            MAP_VERTS,
            MAP_VERTS,
            Vec3::new(WORLD_SIZE, 1.0, WORLD_SIZE),
            HeightFieldFlags::FIX_INTERNAL_EDGES,
        ),
    ));

    // Seamless outer horizon dune sea so the desert stretches to the horizon with no cut-off edges.
    spawn_horizon_dunes(&mut commands, map, horizon_sand, meshes);

    // Safety floor far beneath the heightfield.
    commands.spawn((
        WorldPiece,
        TerrainGround,
        RigidBody::Fixed,
        Collider::cuboid(HALF_SAFE, 1.0, HALF_SAFE),
        Transform::from_xyz(0.0, -4.0, 0.0),
    ));

    // Sculpted layered desert mesas & rock cover formations.
    for (idx, rock_def) in map.rocks.iter().enumerate() {
        spawn_rock_formation(
            &mut commands,
            xyz(rock_def.center),
            Vec3::new(rock_def.size.x, rock_def.size.y, rock_def.size.z),
            idx,
            rock.clone(),
            rock_dark.clone(),
            ink.clone(),
            meshes,
        );
    }

    // Courtyard flagstones, perimeter obelisks, and sietch archway entrance.
    spawn_courtyard_and_sietch(
        &mut commands,
        map,
        sietch.clone(),
        sandstone.clone(),
        glyph_gold.clone(),
        ink.clone(),
        meshes,
    );

    // Procedural desert ruins, monoliths, wind banners, and mesa spires across the dunes.
    for (idx, landmark) in map.landmarks.iter().enumerate() {
        spawn_landmark(
            &mut commands,
            landmark,
            idx,
            sietch.clone(),
            rock_dark.clone(),
            sandstone.clone(),
            banner_cloth.clone(),
            wood_pole.clone(),
            glyph_gold.clone(),
            ink.clone(),
            meshes,
        );
    }

    // Drifting golden desert wind streaks / dust motes.
    spawn_wind_wisps(&mut commands, map, meshes, std_mats);

    // Courtyard cube-socket platforms: raised stone dais, 4 corner brackets, pulsing empty-socket
    // beacon, depressing weighted pad, and glowing power conduits leading to the sealed gate.
    for (index, plate) in map.plates.iter().enumerate() {
        let pos = xyz(plate.center);
        let glow_mat = std_mats.add(StandardMaterial {
            base_color: Color::srgb(0.28, 0.84, 0.96),
            emissive: LinearRgba::new(0.45, 1.9, 2.5, 1.0),
            perceptual_roughness: 0.35,
            ..default()
        });
        let beacon_mat = std_mats.add(StandardMaterial {
            base_color: Color::srgba(0.32, 0.88, 1.0, 0.34),
            emissive: LinearRgba::new(0.4, 1.8, 2.4, 1.0),
            unlit: true,
            alpha_mode: AlphaMode::Blend,
            cull_mode: None,
            ..default()
        });
        let conduit_mat = std_mats.add(StandardMaterial {
            base_color: Color::srgb(0.28, 0.62, 0.72),
            emissive: LinearRgba::new(0.18, 0.65, 0.85, 1.0),
            perceptual_roughness: 0.4,
            ..default()
        });

        commands
            .spawn((
                WorldPiece,
                Plate { index, lit: false },
                Transform::from_translation(pos),
                Visibility::Visible,
            ))
            .with_children(|p| {
                // Raised sandstone pedestal base with crisp toon outline
                p.spawn((
                    Mesh3d(meshes.add(Cuboid::new(2.75, 0.28, 2.75))),
                    MeshMaterial3d(sietch.clone()),
                    Transform::from_xyz(0.0, 0.14, 0.0),
                ));
                p.spawn((
                    OutlineOf,
                    Mesh3d(meshes.add(Cuboid::new(2.85, 0.32, 2.85))),
                    MeshMaterial3d(ink.clone()),
                    Transform::from_xyz(0.0, 0.14, 0.0),
                ));

                // Glowing recessed square socket trim matching the crate footprint
                p.spawn((
                    PlateGlow { index },
                    Mesh3d(meshes.add(Cuboid::new(1.72, 0.08, 1.72))),
                    MeshMaterial3d(glow_mat.clone()),
                    Transform::from_xyz(0.0, 0.29, 0.0),
                ));

                // Depressing weighted inner pad
                p.spawn((
                    PlatePad { index },
                    Mesh3d(meshes.add(Cuboid::new(1.36, 0.12, 1.36))),
                    MeshMaterial3d(plate_mat.clone()),
                    Transform::from_xyz(0.0, 0.34, 0.0),
                ));

                // Four carved corner bumper posts framing the square crate slot
                for (cx, cz) in [
                    (-1.08_f32, -1.08_f32),
                    (1.08, -1.08),
                    (-1.08, 1.08),
                    (1.08, 1.08),
                ] {
                    p.spawn((
                        Mesh3d(meshes.add(Cuboid::new(0.32, 0.56, 0.32))),
                        MeshMaterial3d(sandstone.clone()),
                        Transform::from_xyz(cx, 0.4, cz),
                    ));
                    p.spawn((
                        OutlineOf,
                        Mesh3d(meshes.add(Cuboid::new(0.38, 0.62, 0.38))),
                        MeshMaterial3d(ink.clone()),
                        Transform::from_xyz(cx, 0.4, cz),
                    ));
                    p.spawn((
                        PlateGlow { index },
                        Mesh3d(meshes.add(Sphere::new(0.11))),
                        MeshMaterial3d(glow_mat.clone()),
                        Transform::from_xyz(cx, 0.74, cz),
                    ));
                }

                // Hovering translucent guide cube-frame / beacon column above unoccupied sockets
                p.spawn((
                    PlateBeacon { index },
                    Mesh3d(meshes.add(Cuboid::new(1.16, 1.16, 1.16))),
                    MeshMaterial3d(beacon_mat),
                    Transform::from_xyz(0.0, 1.05, 0.0),
                ));
            });

        // Glowing conduit bar on the ground linking this platform directly to the sealed gate
        let gate_target = Vec3::new(if index == 0 { -1.6 } else { 1.6 }, map.courtyard_y + 0.06, map.gate.z + 0.5);
        let start = Vec3::new(pos.x, pos.y + 0.08, pos.z);
        let delta = gate_target - start;
        let len = delta.length();
        let mid = (start + gate_target) * 0.5;
        let yaw = delta.x.atan2(delta.z);
        commands.spawn((
            WorldPiece,
            PlateConduit { index },
            Mesh3d(meshes.add(Cuboid::new(0.26, 0.09, len))),
            MeshMaterial3d(conduit_mat),
            Transform::from_translation(mid).with_rotation(Quat::from_rotation_y(yaw)),
        ));
    }

    // Pushable / carryable puzzle crates.
    for item in map.crates.iter() {
        let pos = xyz(item.center);
        commands
            .spawn((
                WorldPiece,
                CrateBody,
                Mesh3d(meshes.add(Cuboid::new(1.1, 1.1, 1.1))),
                MeshMaterial3d(crate_mat.clone()),
                Transform::from_translation(pos),
                RigidBody::Dynamic,
                Collider::cuboid(0.55, 0.55, 0.55),
                Friction::coefficient(0.9),
                Restitution::coefficient(0.0),
                Velocity::zero(),
                Damping {
                    linear_damping: 1.4,
                    angular_damping: 2.0,
                },
                ExternalImpulse::default(),
            ))
            .with_children(|child| {
                child.spawn((
                    OutlineOf,
                    Mesh3d(meshes.add(Cuboid::new(1.18, 1.18, 1.18))),
                    MeshMaterial3d(ink.clone()),
                    Transform::IDENTITY,
                ));
            });
    }

    // Sealed sietch gate.
    commands
        .spawn((
            WorldPiece,
            Gate,
            Mesh3d(meshes.add(Cuboid::new(4.4, 3.2, 0.5))),
            MeshMaterial3d(gate_mat),
            Transform::from_translation(xyz(map.gate)),
            RigidBody::Fixed,
            Collider::cuboid(2.2, 1.6, 0.25),
        ))
        .with_children(|child| {
            child.spawn((
                OutlineOf,
                Mesh3d(meshes.add(Cuboid::new(4.55, 3.35, 0.58))),
                MeshMaterial3d(ink.clone()),
                Transform::IDENTITY,
            ));
        });

    // Floating sunshards.
    for (index, shard) in map.shards.iter().enumerate() {
        commands.spawn((
            WorldPiece,
            Sunshard { index },
            ShardBillboard,
            Mesh3d(meshes.add(Rectangle::new(1.15, 1.15))),
            MeshMaterial3d(shard_mat.clone()),
            Transform::from_translation(xyz(*shard)),
        ));
    }

    // Sietch resonance seals with carved sandstone pedestals & reactive glowing cores.
    for seal in &map.seals {
        let core_mat = std_mats.add(StandardMaterial {
            base_color: Color::srgb(0.45, 0.55, 0.65),
            emissive: LinearRgba::new(0.18, 0.25, 0.32, 1.0),
            perceptual_roughness: 0.4,
            ..default()
        });
        commands
            .spawn((
                WorldPiece,
                SealNode { order: seal.order },
                Mesh3d(meshes.add(Cylinder::new(0.75, 0.32))),
                MeshMaterial3d(plate_mat.clone()),
                Transform::from_translation(xyz(seal.center) - Vec3::Y * 0.4),
            ))
            .with_children(|s| {
                s.spawn((
                    SealGlow { order: seal.order },
                    Mesh3d(meshes.add(Cone::new(0.24, 0.62))),
                    MeshMaterial3d(core_mat),
                    Transform::from_xyz(0.0, 0.72, 0.0),
                ));
            });
    }
}

fn spawn_sky_dome(
    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
) {
    let sky_mat = std_mats.add(StandardMaterial {
        base_color: Color::WHITE,
        unlit: true,
        cull_mode: None,
        fog_enabled: false,
        ..default()
    });
    let primary_sun_mat = std_mats.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.96, 0.84),
        emissive: LinearRgba::new(3.5, 2.9, 1.7, 1.0),
        unlit: true,
        fog_enabled: false,
        ..default()
    });
    let primary_halo_mat = std_mats.add(StandardMaterial {
        base_color: Color::srgba(1.0, 0.82, 0.46, 0.32),
        emissive: LinearRgba::new(1.8, 1.1, 0.4, 1.0),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        cull_mode: None,
        fog_enabled: false,
        ..default()
    });
    let second_sun_mat = std_mats.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.82, 0.56),
        emissive: LinearRgba::new(2.2, 1.4, 0.6, 1.0),
        unlit: true,
        fog_enabled: false,
        ..default()
    });
    let star_mat = std_mats.add(StandardMaterial {
        base_color: Color::srgb(1.0, 0.95, 0.88),
        emissive: LinearRgba::new(2.2, 2.0, 1.8, 1.0),
        unlit: true,
        fog_enabled: false,
        ..default()
    });

    let sun_dir = SUN_DIRECTION.normalize();
    let sun_pos = sun_dir * 210.0;
    let second_dir = Vec3::new(0.24, 0.56, -0.79).normalize();
    let second_pos = second_dir * 215.0;

    commands
        .spawn((
            WorldPiece,
            SkyDome,
            Mesh3d(meshes.add(sky_dome_mesh(240.0))),
            MeshMaterial3d(sky_mat),
            Transform::IDENTITY,
            Visibility::Visible,
            bevy::camera::visibility::NoFrustumCulling,
        ))
        .with_children(|sky| {
            // Primary desert sun + soft golden halo
            sky.spawn((
                Mesh3d(meshes.add(Sphere::new(19.0))),
                MeshMaterial3d(primary_sun_mat),
                Transform::from_translation(sun_pos),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            sky.spawn((
                Mesh3d(meshes.add(Sphere::new(34.0))),
                MeshMaterial3d(primary_halo_mat),
                Transform::from_translation(sun_pos),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            // Smaller companion sun
            sky.spawn((
                Mesh3d(meshes.add(Sphere::new(8.5))),
                MeshMaterial3d(second_sun_mat),
                Transform::from_translation(second_pos),
                bevy::camera::visibility::NoFrustumCulling,
            ));
            // High twilight stars
            for idx in 0..26_u32 {
                let az = (idx as f32 * 2.39996) % TAU;
                let elev = 0.52 + ((idx * 37 % 100) as f32 / 100.0) * 0.42;
                let r = 225.0;
                let pos = Vec3::new(
                    r * elev.cos() * az.cos(),
                    r * elev.sin(),
                    r * elev.cos() * az.sin(),
                );
                let size = 0.45 + ((idx * 17 % 10) as f32) * 0.06;
                sky.spawn((
                    Mesh3d(meshes.add(Sphere::new(size))),
                    MeshMaterial3d(star_mat.clone()),
                    Transform::from_translation(pos),
                    bevy::camera::visibility::NoFrustumCulling,
                ));
            }
        });
}

fn sky_dome_mesh(radius: f32) -> Mesh {
    let rings = 20_usize;
    let sectors = 36_usize;
    let mut positions = Vec::new();
    let mut normals = Vec::new();
    let mut colors = Vec::new();
    let mut indices = Vec::new();

    for r in 0..=rings {
        let v = r as f32 / rings as f32;
        // From -20 deg below horizon up to +90 deg zenith
        let phi = -0.35 + v * (PI * 0.5 + 0.35);
        let y = phi.sin();
        let ring_r = phi.cos();
        let color = sky_gradient_color(y);
        for s in 0..=sectors {
            let u = s as f32 / sectors as f32;
            let theta = u * TAU;
            let x = ring_r * theta.cos();
            let z = ring_r * theta.sin();
            positions.push([x * radius, y * radius, z * radius]);
            normals.push([-x, -y, -z]);
            colors.push(color);
        }
    }

    let stride = (sectors + 1) as u32;
    for r in 0..rings as u32 {
        for s in 0..sectors as u32 {
            let i0 = r * stride + s;
            let i1 = i0 + 1;
            let i2 = i0 + stride;
            let i3 = i2 + 1;
            indices.extend_from_slice(&[i0, i1, i2, i1, i3, i2]);
        }
    }

    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default());
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_NORMAL, normals);
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    mesh.insert_indices(Indices::U32(indices));
    mesh
}

fn sky_gradient_color(height_ratio: f32) -> [f32; 4] {
    let h = height_ratio.clamp(0.0, 1.0);
    // Warm golden horizon -> sunset coral -> dusty desert violet -> twilight indigo zenith
    let c0 = Vec3::new(0.98, 0.72, 0.44);
    let c1 = Vec3::new(0.90, 0.47, 0.34);
    let c2 = Vec3::new(0.38, 0.24, 0.42);
    let c3 = Vec3::new(0.12, 0.13, 0.26);
    let rgb = if h < 0.22 {
        c0.lerp(c1, h / 0.22)
    } else if h < 0.55 {
        c1.lerp(c2, (h - 0.22) / 0.33)
    } else {
        c2.lerp(c3, (h - 0.55) / 0.45)
    };
    let linear = LinearRgba::from(Color::srgb(rgb.x, rgb.y, rgb.z));
    [linear.red, linear.green, linear.blue, 1.0]
}

fn spawn_horizon_dunes(
    commands: &mut Commands,
    map: &MapDef,
    material: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
) {
    let rings = 10_usize;
    let segments = 72_usize;
    let mut positions = Vec::new();
    let mut uvs = Vec::new();
    let mut colors = Vec::new();
    let mut indices = Vec::new();

    for r in 0..=rings {
        let t = r as f32 / rings as f32;
        let radius = HALF_WORLD - 1.5 + t.powf(1.35) * 195.0;
        for s in 0..=segments {
            let angle = (s as f32 / segments as f32) * TAU;
            let (sa, ca) = angle.sin_cos();
            // Project inner ring onto the square perimeter of the playable heightfield so it joins seamlessly.
            let max_axis = ca.abs().max(sa.abs()).max(1e-4);
            let square_x = (ca / max_axis) * (HALF_WORLD - 0.5);
            let square_z = (sa / max_axis) * (HALF_WORLD - 0.5);
            let circle_x = ca * radius;
            let circle_z = sa * radius;
            let blend = (t * 2.4).clamp(0.0, 1.0);
            let wx = square_x + (circle_x - square_x) * blend;
            let wz = square_z + (circle_z - square_z) * blend;

            let edge_y = map.height_at(square_x, square_z);
            let ridge = ((angle * 7.0 + t * 5.0).sin() * 0.5 + 0.5) * 7.5
                + ((angle * 13.0 - t * 3.0).cos() * 0.5 + 0.5) * 4.0;
            let y = edge_y + blend * (ridge * (0.4 + t * 1.1) + t * 8.0);

            positions.push([wx, y, wz]);
            uvs.push([wx / 14.0, wz / 14.0]);

            let shade = (0.86 + (ridge / 12.0) * 0.2).clamp(0.75, 1.08);
            let col = LinearRgba::from(Color::srgb(shade, shade * 0.88, shade * 0.72));
            colors.push([col.red, col.green, col.blue, 1.0]);
        }
    }

    let stride = (segments + 1) as u32;
    for r in 0..rings as u32 {
        for s in 0..segments as u32 {
            let i0 = r * stride + s;
            let i1 = i0 + 1;
            let i2 = i0 + stride;
            let i3 = i2 + 1;
            indices.extend_from_slice(&[i0, i2, i1, i1, i2, i3]);
        }
    }

    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default());
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions);
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uvs);
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    mesh.insert_indices(Indices::U32(indices));
    mesh.compute_normals();

    commands.spawn((
        WorldPiece,
        Mesh3d(meshes.add(mesh)),
        MeshMaterial3d(material),
        Transform::IDENTITY,
        Visibility::Visible,
        bevy::camera::visibility::NoFrustumCulling,
    ));
}

fn spawn_rock_formation(
    commands: &mut Commands,
    center: Vec3,
    size: Vec3,
    idx: usize,
    material: Handle<StandardMaterial>,
    dark_mat: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
) {
    // Keep the exact physics cuboid collider for safe-ground rock cover.
    let mut root = commands.spawn((
        WorldPiece,
        Transform::from_translation(center),
        Visibility::Visible,
        RigidBody::Fixed,
        Collider::cuboid(size.x * 0.5, size.y * 0.5, size.z * 0.5),
    ));

    let tilt = ((idx as f32 * 1.7).sin()) * 0.06;
    let base_r = size.x.max(size.z) * 0.56;
    let top_r = base_r * 0.72;

    root.with_children(|rock| {
        // Flared weathered mesa base blending into the sand
        rock.spawn((
            Mesh3d(meshes.add(ConicalFrustum {
                radius_top: top_r,
                radius_bottom: base_r * 1.18,
                height: size.y * 0.78,
            })),
            MeshMaterial3d(dark_mat.clone()),
            Transform::from_xyz(0.0, -size.y * 0.14, 0.0),
        ));
        rock.spawn((
            OutlineOf,
            Mesh3d(meshes.add(ConicalFrustum {
                radius_top: top_r + 0.08,
                radius_bottom: base_r * 1.18 + 0.08,
                height: size.y * 0.8,
            })),
            MeshMaterial3d(ink.clone()),
            Transform::from_xyz(0.0, -size.y * 0.14, 0.0),
        ));

        // Main stepped sandstone block
        rock.spawn((
            Mesh3d(meshes.add(Cuboid::new(size.x * 0.96, size.y * 0.92, size.z * 0.96))),
            MeshMaterial3d(material.clone()),
            Transform::from_xyz(0.0, -size.y * 0.02, 0.0).with_rotation(Quat::from_rotation_y(tilt)),
        ));
        rock.spawn((
            OutlineOf,
            Mesh3d(meshes.add(Cuboid::new(size.x * 0.96 + 0.1, size.y * 0.92 + 0.1, size.z * 0.96 + 0.1))),
            MeshMaterial3d(ink.clone()),
            Transform::from_xyz(0.0, -size.y * 0.02, 0.0).with_rotation(Quat::from_rotation_y(tilt)),
        ));

        // Sun-bleached cap slab + flanking boulder
        rock.spawn((
            Mesh3d(meshes.add(Cuboid::new(size.x * 0.72, size.y * 0.24, size.z * 0.72))),
            MeshMaterial3d(material.clone()),
            Transform::from_xyz(size.x * 0.08, size.y * 0.44, -size.z * 0.06)
                .with_rotation(Quat::from_rotation_y(-tilt * 1.6)),
        ));
        rock.spawn((
            Mesh3d(meshes.add(ConicalFrustum {
                radius_top: size.x * 0.14,
                radius_bottom: size.x * 0.3,
                height: size.y * 0.46,
            })),
            MeshMaterial3d(dark_mat),
            Transform::from_xyz(-size.x * 0.42, -size.y * 0.3, size.z * 0.28),
        ));
    });
}

fn spawn_courtyard_and_sietch(
    commands: &mut Commands,
    map: &MapDef,
    sietch: Handle<StandardMaterial>,
    sandstone: Handle<StandardMaterial>,
    glyph_gold: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
) {
    // Sunken sandstone walkway flagstones from spawn toward the sealed gate
    for step in 0..8 {
        let z = 20.5 - step as f32 * 2.4;
        let width = if step % 2 == 0 { 3.6 } else { 3.0 };
        let y = map.height_at(0.0, z) + 0.03;
        commands.spawn((
            WorldPiece,
            Mesh3d(meshes.add(Cuboid::new(width, 0.08, 1.5))),
            MeshMaterial3d(sandstone.clone()),
            Transform::from_xyz(0.0, y, z),
        ));
    }

    // Courtyard weathered corner obelisks framing the puzzle plaza
    for (x, z, h) in [
        (-10.5_f32, 18.5_f32, 4.2_f32),
        (10.5, 18.5, 3.6),
        (-10.5, 4.5, 4.8),
        (10.5, 4.5, 4.8),
    ] {
        let y = map.height_at(x, z);
        spawn_obelisk(
            commands,
            Vec3::new(x, y, z),
            h,
            sietch.clone(),
            glyph_gold.clone(),
            ink.clone(),
            meshes,
        );
    }

    // Carved sietch gate archway pylons + overhead lintel
    for side in [-2.8_f32, 2.8] {
        spawn_box(
            commands,
            Vec3::new(side, map.courtyard_y + 2.3, map.gate.z),
            Vec3::new(1.3, 4.6, 1.4),
            sietch.clone(),
            ink.clone(),
            meshes,
            true,
        );
    }
    spawn_box(
        commands,
        Vec3::new(0.0, map.courtyard_y + 4.8, map.gate.z),
        Vec3::new(7.4, 1.0, 1.6),
        sietch.clone(),
        ink.clone(),
        meshes,
        true,
    );
    commands.spawn((
        WorldPiece,
        Mesh3d(meshes.add(Cuboid::new(4.2, 0.18, 1.68))),
        MeshMaterial3d(glyph_gold),
        Transform::from_xyz(0.0, map.courtyard_y + 4.78, map.gate.z),
    ));

    // Sietch sanctuary floor & sculpted stone walls
    spawn_box(
        commands,
        Vec3::new(0.0, map.cave_y - 0.2, -22.0),
        Vec3::new(16.0, 0.4, 16.0),
        sietch.clone(),
        ink.clone(),
        meshes,
        true,
    );
    spawn_box(
        commands,
        Vec3::new(-7.6, map.cave_y + 2.4, -22.0),
        Vec3::new(0.8, 5.0, 16.0),
        sietch.clone(),
        ink.clone(),
        meshes,
        true,
    );
    spawn_box(
        commands,
        Vec3::new(7.6, map.cave_y + 2.4, -22.0),
        Vec3::new(0.8, 5.0, 16.0),
        sietch.clone(),
        ink.clone(),
        meshes,
        true,
    );
}

fn spawn_obelisk(
    commands: &mut Commands,
    base: Vec3,
    height: f32,
    stone: Handle<StandardMaterial>,
    glyph_gold: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
) {
    commands
        .spawn((
            WorldPiece,
            Transform::from_translation(base),
            Visibility::Visible,
            RigidBody::Fixed,
            Collider::cuboid(0.55, height * 0.5, 0.55),
        ))
        .with_children(|ob| {
            ob.spawn((
                Mesh3d(meshes.add(ConicalFrustum {
                    radius_top: 0.36,
                    radius_bottom: 0.62,
                    height,
                })),
                MeshMaterial3d(stone.clone()),
                Transform::from_xyz(0.0, height * 0.5, 0.0),
            ));
            ob.spawn((
                OutlineOf,
                Mesh3d(meshes.add(ConicalFrustum {
                    radius_top: 0.4,
                    radius_bottom: 0.66,
                    height: height + 0.06,
                })),
                MeshMaterial3d(ink.clone()),
                Transform::from_xyz(0.0, height * 0.5, 0.0),
            ));
            ob.spawn((
                Mesh3d(meshes.add(Cone::new(0.36, 0.65))),
                MeshMaterial3d(stone),
                Transform::from_xyz(0.0, height + 0.32, 0.0),
            ));
            ob.spawn((
                Mesh3d(meshes.add(Cylinder::new(0.47, 0.16))),
                MeshMaterial3d(glyph_gold),
                Transform::from_xyz(0.0, height * 0.72, 0.0),
            ));
        });
}

#[allow(clippy::too_many_arguments)]
fn spawn_landmark(
    commands: &mut Commands,
    landmark: &Landmark,
    idx: usize,
    sietch: Handle<StandardMaterial>,
    rock_dark: Handle<StandardMaterial>,
    sandstone: Handle<StandardMaterial>,
    banner_cloth: Handle<StandardMaterial>,
    wood_pole: Handle<StandardMaterial>,
    glyph_gold: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
) {
    let pos = xyz(landmark.center);
    let s = landmark.scale;
    match landmark.kind {
        LandmarkKind::RuinedArch => {
            commands
                .spawn((
                    WorldPiece,
                    Transform::from_translation(pos)
                        .with_rotation(Quat::from_rotation_y(landmark.yaw)),
                    Visibility::Visible,
                ))
                .with_children(|arch| {
                    for (side, tilt) in [(-1.8 * s, 0.06_f32), (1.8 * s, -0.09)] {
                        arch.spawn((
                            Mesh3d(meshes.add(Cuboid::new(0.95 * s, 4.2 * s, 0.95 * s))),
                            MeshMaterial3d(sietch.clone()),
                            Transform::from_xyz(side, 1.8 * s, 0.0)
                                .with_rotation(Quat::from_rotation_z(tilt)),
                        ));
                        arch.spawn((
                            OutlineOf,
                            Mesh3d(meshes.add(Cuboid::new(
                                0.95 * s + 0.09,
                                4.2 * s + 0.09,
                                0.95 * s + 0.09,
                            ))),
                            MeshMaterial3d(ink.clone()),
                            Transform::from_xyz(side, 1.8 * s, 0.0)
                                .with_rotation(Quat::from_rotation_z(tilt)),
                        ));
                    }
                    arch.spawn((
                        Mesh3d(meshes.add(Cuboid::new(5.1 * s, 0.85 * s, 1.15 * s))),
                        MeshMaterial3d(sandstone),
                        Transform::from_xyz(0.0, 4.0 * s, 0.0)
                            .with_rotation(Quat::from_rotation_z(-0.04)),
                    ));
                });
        }
        LandmarkKind::Monolith => {
            spawn_obelisk(
                commands,
                pos - Vec3::Y * 0.25,
                4.8 * s,
                sietch,
                glyph_gold,
                ink,
                meshes,
            );
        }
        LandmarkKind::BannerPole => {
            let h = 4.6 * s;
            commands
                .spawn((
                    WorldPiece,
                    Transform::from_translation(pos)
                        .with_rotation(Quat::from_rotation_y(landmark.yaw)),
                    Visibility::Visible,
                ))
                .with_children(|pole| {
                    pole.spawn((
                        Mesh3d(meshes.add(Cylinder::new(0.09 * s, h))),
                        MeshMaterial3d(wood_pole),
                        Transform::from_xyz(0.0, h * 0.5, 0.0),
                    ));
                    pole.spawn((
                        Mesh3d(meshes.add(Sphere::new(0.18 * s))),
                        MeshMaterial3d(glyph_gold),
                        Transform::from_xyz(0.0, h + 0.1 * s, 0.0),
                    ));
                    pole.spawn((
                        WindBanner {
                            phase: idx as f32 * 1.13,
                        },
                        Mesh3d(meshes.add(Cuboid::new(0.05, 1.55 * s, 0.9 * s))),
                        MeshMaterial3d(banner_cloth),
                        Transform::from_xyz(0.0, h - 0.85 * s, 0.5 * s),
                    ));
                });
        }
        LandmarkKind::MesaSpire => {
            let h = 5.4 * s;
            commands
                .spawn((
                    WorldPiece,
                    Transform::from_translation(pos)
                        .with_rotation(Quat::from_rotation_y(landmark.yaw)),
                    Visibility::Visible,
                    RigidBody::Fixed,
                    Collider::cylinder(h * 0.45, 0.95 * s),
                ))
                .with_children(|spire| {
                    spire.spawn((
                        Mesh3d(meshes.add(ConicalFrustum {
                            radius_top: 0.42 * s,
                            radius_bottom: 1.45 * s,
                            height: h,
                        })),
                        MeshMaterial3d(rock_dark),
                        Transform::from_xyz(0.0, h * 0.45, 0.0),
                    ));
                    spire.spawn((
                        OutlineOf,
                        Mesh3d(meshes.add(ConicalFrustum {
                            radius_top: 0.48 * s,
                            radius_bottom: 1.52 * s,
                            height: h + 0.08,
                        })),
                        MeshMaterial3d(ink),
                        Transform::from_xyz(0.0, h * 0.45, 0.0),
                    ));
                });
        }
    }
}

fn spawn_wind_wisps(
    commands: &mut Commands,
    map: &MapDef,
    meshes: &mut Assets<Mesh>,
    std_mats: &mut Assets<StandardMaterial>,
) {
    let wisp_mat = std_mats.add(StandardMaterial {
        base_color: Color::srgba(1.0, 0.9, 0.68, 0.28),
        emissive: LinearRgba::new(0.6, 0.42, 0.2, 1.0),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        ..default()
    });
    let wisp_mesh = meshes.add(Cuboid::new(2.2, 0.04, 0.07));
    for i in 0..28_usize {
        let fx = ((i * 29) % 100) as f32 / 100.0;
        let fz = ((i * 47 + 13) % 100) as f32 / 100.0;
        let x = -48.0 + fx * 96.0;
        let z = -42.0 + fz * 84.0;
        let height_offset = 0.45 + (i % 5) as f32 * 0.45;
        let y = map.height_at(x, z) + height_offset;
        commands.spawn((
            WorldPiece,
            WindWisp {
                speed: 7.5 + (i % 4) as f32 * 2.2,
                phase: i as f32 * 0.9,
                height_offset,
            },
            Mesh3d(wisp_mesh.clone()),
            MeshMaterial3d(wisp_mat.clone()),
            Transform::from_xyz(x, y, z).with_rotation(Quat::from_rotation_y(-0.35)),
        ));
    }
}

pub fn animate_landscape(
    time: Res<Time>,
    session: Res<Session>,
    mut banners: Query<(&WindBanner, &mut Transform), Without<WindWisp>>,
    mut wisps: Query<(&WindWisp, &mut Transform), Without<WindBanner>>,
) {
    let t = time.elapsed_secs();
    let dt = time.delta_secs().min(0.05);

    for (banner, mut tf) in &mut banners {
        let wave = (t * 3.8 + banner.phase).sin() * 0.24 + (t * 7.1 + banner.phase).cos() * 0.08;
        tf.rotation = Quat::from_euler(EulerRot::YXZ, wave, 0.0, 0.08 + wave * 0.3);
    }

    let wind_dir = Vec2::new(0.94, 0.34);
    for (wisp, mut tf) in &mut wisps {
        tf.translation.x += wind_dir.x * wisp.speed * dt;
        tf.translation.z += wind_dir.y * wisp.speed * dt;
        if tf.translation.x > 52.0 {
            tf.translation.x = -52.0;
        }
        if tf.translation.z > 48.0 {
            tf.translation.z = -48.0;
        }
        let ground = session.map.height_at(tf.translation.x, tf.translation.z);
        tf.translation.y = ground + wisp.height_offset + (t * 2.2 + wisp.phase).sin() * 0.25;
    }
}

fn spawn_box(
    commands: &mut Commands,
    center: Vec3,
    size: Vec3,
    material: Handle<StandardMaterial>,
    ink: Handle<StandardMaterial>,
    meshes: &mut Assets<Mesh>,
    collide: bool,
) {
    let mut entity = commands.spawn((
        WorldPiece,
        Mesh3d(meshes.add(Cuboid::new(size.x, size.y, size.z))),
        MeshMaterial3d(material),
        Transform::from_translation(center),
    ));
    if collide {
        entity.insert((
            RigidBody::Fixed,
            Collider::cuboid(size.x * 0.5, size.y * 0.5, size.z * 0.5),
        ));
    }
    entity.with_children(|child| {
        child.spawn((
            OutlineOf,
            Mesh3d(meshes.add(Cuboid::new(size.x + 0.08, size.y + 0.08, size.z + 0.08))),
            MeshMaterial3d(ink),
            Transform::IDENTITY,
        ));
    });
}

fn heightfield_mesh(map: &MapDef) -> Mesh {
    let heights = &map.heights;
    let mut positions = Vec::with_capacity(MAP_VERTS * MAP_VERTS);
    let mut uvs = Vec::with_capacity(MAP_VERTS * MAP_VERTS);
    let mut indices = Vec::with_capacity(MAP_CELLS * MAP_CELLS * 6);

    let mut min_h = f32::MAX;
    let mut max_h = f32::MIN;
    for &h in heights {
        min_h = min_h.min(h);
        max_h = max_h.max(h);
    }
    let h_span = (max_h - min_h).max(0.01);

    for z in 0..MAP_VERTS {
        for x in 0..MAP_VERTS {
            let wx = -WORLD_SIZE * 0.5 + (x as f32 / MAP_CELLS as f32) * WORLD_SIZE;
            let wz = -WORLD_SIZE * 0.5 + (z as f32 / MAP_CELLS as f32) * WORLD_SIZE;
            let y = heights[z * MAP_VERTS + x];
            positions.push([wx, y, wz]);
            uvs.push([wx / 14.0, wz / 14.0]);
        }
    }
    for z in 0..MAP_CELLS {
        for x in 0..MAP_CELLS {
            let i = (z * MAP_VERTS + x) as u32;
            let stride = MAP_VERTS as u32;
            indices.extend_from_slice(&[i, i + stride, i + 1, i + 1, i + stride, i + stride + 1]);
        }
    }

    let mut mesh = Mesh::new(PrimitiveTopology::TriangleList, RenderAssetUsages::default());
    mesh.insert_attribute(Mesh::ATTRIBUTE_POSITION, positions.clone());
    mesh.insert_attribute(Mesh::ATTRIBUTE_UV_0, uvs);
    mesh.insert_indices(Indices::U32(indices));
    mesh.compute_normals();

    // Paint subtle vertex-color desert grading (sunlit gold ridges vs rich terracotta troughs).
    let sun_dir = SUN_DIRECTION.normalize();
    let normals = mesh
        .attribute(Mesh::ATTRIBUTE_NORMAL)
        .and_then(|attr| attr.as_float3())
        .map(|slice| slice.to_vec())
        .unwrap_or_else(|| vec![[0.0, 1.0, 0.0]; positions.len()]);

    let mut colors = Vec::with_capacity(positions.len());
    for (pos, norm) in positions.iter().zip(normals.iter()) {
        let h_norm = ((pos[1] - min_h) / h_span).clamp(0.0, 1.0);
        let n = Vec3::from_array(*norm).normalize_or_zero();
        let sun_facing = (n.dot(sun_dir) * 0.5 + 0.5).clamp(0.0, 1.0);
        let slope = (1.0 - n.y).clamp(0.0, 1.0);

        let trough = Vec3::new(0.84, 0.62, 0.48);
        let crest = Vec3::new(1.06, 0.96, 0.82);
        let mut rgb = trough.lerp(crest, (h_norm * 0.58 + sun_facing * 0.42).clamp(0.0, 1.0));
        // Steep slip-faces pick up slightly deeper burnt sienna contrast.
        rgb = rgb.lerp(Vec3::new(0.78, 0.52, 0.38), slope * 0.45);
        if map.on_courtyard(pos[0], pos[2]) {
            rgb = rgb.lerp(Vec3::new(0.95, 0.87, 0.74), 0.25);
        }
        let linear = LinearRgba::from(Color::srgb(
            rgb.x.clamp(0.0, 1.2),
            rgb.y.clamp(0.0, 1.2),
            rgb.z.clamp(0.0, 1.2),
        ));
        colors.push([linear.red, linear.green, linear.blue, 1.0]);
    }
    mesh.insert_attribute(Mesh::ATTRIBUTE_COLOR, colors);
    mesh
}

pub fn follow_sky(
    camera: Query<&Transform, (With<Camera3d>, Without<SkyDome>)>,
    mut sky: Query<&mut Transform, (With<SkyDome>, Without<Camera3d>)>,
) {
    let Ok(camera) = camera.single() else {
        return;
    };
    for mut transform in &mut sky {
        transform.translation = camera.translation;
    }
}

pub fn face_shard_billboards(
    camera: Query<&Transform, (With<Camera3d>, Without<ShardBillboard>)>,
    mut shards: Query<&mut Transform, With<ShardBillboard>>,
) {
    let Ok(camera) = camera.single() else {
        return;
    };
    for mut shard in &mut shards {
        let away =
            shard.translation - Vec3::new(camera.translation.x, shard.translation.y, camera.translation.z);
        shard.look_to(away, Vec3::Y);
    }
}

