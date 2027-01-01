#![allow(clippy::type_complexity, clippy::too_many_arguments)]

use bevy::prelude::*;
use bevy_rapier3d::prelude::*;

mod assets;
mod camera;
mod cli;
mod input;
mod mapgen;
mod rng;
mod hud;
mod wander;
mod player;
mod puzzle;
mod session;
mod toon;
mod world;

use crate::assets::{load_or_paint, GameTextures};
use crate::camera::{follow_player, grab_cursor, rotate_camera, spawn_camera};
use crate::cli::Cli;
use crate::hud::{spawn_hud, update_hud};
use crate::input::{read_player_input, PlayerInput};
use crate::player::{
    animate_hero, face_hero, grab_crates, move_local_player, spawn_heroes, worm_and_tremor,
    LocalPlayer,
};
use crate::puzzle::{animate_puzzle_visuals, tick_puzzles};
use crate::session::{Session, WorldPiece};
use crate::toon::ToonPlugin;
use crate::world::{animate_landscape, face_shard_billboards, follow_sky, spawn_world};

fn main() {
    let cli = Cli::parse();
    App::new()
        .insert_resource(ClearColor(Color::srgb(0.95, 0.70, 0.45)))
        .insert_resource(GlobalAmbientLight {
            color: Color::srgb(1.0, 0.86, 0.72),
            brightness: 260.0,
            ..default()
        })
        .insert_resource(Session::from_cli(&cli))
        .init_resource::<PlayerInput>()
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin {
                    primary_window: Some(Window {
                        title: "Sunward".into(),
                        ..default()
                    }),
                    ..default()
                })
                .set(AssetPlugin {
                    file_path: format!("{}/assets", env!("CARGO_MANIFEST_DIR")),
                    ..default()
                }),
        )
        .add_plugins(RapierPhysicsPlugin::<NoUserData>::default())
        .add_plugins(ToonPlugin)
        .add_systems(Startup, setup)
        .add_systems(
            Update,
            (
                (
                    read_player_input,
                    grab_cursor,
                    rotate_camera,
                    move_local_player,
                    face_hero,
                    animate_hero,
                )
                    .chain(),
                regenerate_on_r.after(read_player_input),
                grab_crates.after(face_hero),
                worm_and_tremor.after(move_local_player),
                crate::wander::chirp.after(read_player_input),
                crate::wander::grow_chirps,
                animate_landscape,
                tick_puzzles.after(grab_crates),
                animate_puzzle_visuals.after(tick_puzzles),
                update_hud.after(tick_puzzles),
            ),
        )
        .add_systems(
            PostUpdate,
            (
                (follow_player, (follow_sky, face_shard_billboards)).chain(),
                crate::wander::follow_scarves,
            )
                .after(PhysicsSet::Writeback)
                .before(TransformSystems::Propagate),
        )
        .run();
}

fn setup(
    mut commands: Commands,
    asset_server: Res<AssetServer>,
    mut images: ResMut<Assets<Image>>,
    session: Res<Session>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut std_mats: ResMut<Assets<StandardMaterial>>,
    world: Query<Entity, With<WorldPiece>>,
    heroes: Query<Entity, With<LocalPlayer>>,
) {
    let textures = load_or_paint(&asset_server, &mut images);
    spawn_camera(commands.reborrow());
    spawn_hud(commands.reborrow(), &textures);
    spawn_world(
        commands.reborrow(),
        &session,
        &textures,
        &mut meshes,
        &mut std_mats,
        &world,
    );
    spawn_heroes(
        commands.reborrow(),
        &session,
        &textures,
        &mut meshes,
        &mut std_mats,
        &heroes,
    );
    commands.insert_resource(textures);
}

fn regenerate_on_r(
    input: Res<PlayerInput>,
    mut session: ResMut<Session>,
    mut commands: Commands,
    textures: Res<GameTextures>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut std_mats: ResMut<Assets<StandardMaterial>>,
    world: Query<Entity, With<WorldPiece>>,
    heroes: Query<Entity, With<LocalPlayer>>,
) {
    if !input.regenerate_just_pressed {
        return;
    }
    let seed = session.map.seed.wrapping_add(1);
    session.rebuild(seed);
    spawn_world(
        commands.reborrow(),
        &session,
        &textures,
        &mut meshes,
        &mut std_mats,
        &world,
    );
    spawn_heroes(
        commands,
        &session,
        &textures,
        &mut meshes,
        &mut std_mats,
        &heroes,
    );
}
