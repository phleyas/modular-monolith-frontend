use crate::input::PlayerInput;
use crate::player::LocalPlayer;
use crate::session::Session;
use crate::world::SUN_DIRECTION;
use bevy::{
    input::mouse::AccumulatedMouseMotion,
    pbr::{DistanceFog, FogFalloff},
    prelude::*,
    window::{CursorGrabMode, CursorMoved, CursorOptions, PrimaryWindow},
};

const MOUSE_YAW_SENSITIVITY: f32 = 0.0035;
const MOUSE_PITCH_SENSITIVITY: f32 = 0.003;
const STICK_YAW_SPEED: f32 = 2.4;
const STICK_PITCH_SPEED: f32 = 1.7;
const MIN_PITCH: f32 = -0.85;
const MAX_PITCH: f32 = 0.12;

#[derive(Component)]
pub struct FollowCam {
    pub yaw: f32,
    pub pitch: f32,
}

impl FollowCam {
    pub fn forward_xz(&self) -> Vec3 {
        Vec3::new(-self.yaw.sin(), 0.0, -self.yaw.cos())
    }

    pub fn right_xz(&self) -> Vec3 {
        Vec3::new(self.yaw.cos(), 0.0, -self.yaw.sin())
    }
}

pub fn spawn_camera(mut commands: Commands) {
    commands.spawn((
        Camera3d::default(),
        FollowCam {
            yaw: 0.0,
            pitch: -0.18,
        },
        DistanceFog {
            color: Color::srgb(0.95, 0.70, 0.45),
            directional_light_color: Color::srgba(1.0, 0.88, 0.60, 0.68),
            directional_light_exponent: 16.0,
            falloff: FogFalloff::Linear {
                start: 44.0,
                end: 190.0,
            },
        },
        Transform::from_xyz(0.0, 8.0, 32.0).looking_at(Vec3::new(0.0, 6.0, 12.0), Vec3::Y),
    ));
    let sun_pos = SUN_DIRECTION.normalize() * 140.0;
    commands.spawn((
        DirectionalLight {
            illuminance: 22_000.0,
            shadow_maps_enabled: true,
            color: Color::srgb(1.0, 0.88, 0.66),
            ..default()
        },
        Transform::from_translation(sun_pos).looking_at(Vec3::ZERO, Vec3::Y),
    ));
}

pub fn grab_cursor(
    mut windows: Query<(&Window, &mut CursorOptions), With<PrimaryWindow>>,
    mouse: Res<ButtonInput<MouseButton>>,
    keys: Res<ButtonInput<KeyCode>>,
) {
    let Ok((window, mut cursor)) = windows.single_mut() else {
        return;
    };
    if !window.focused {
        if cursor.grab_mode != CursorGrabMode::None {
            cursor.visible = true;
            cursor.grab_mode = CursorGrabMode::None;
        }
        return;
    }
    if mouse.just_pressed(MouseButton::Left) && cursor.grab_mode != CursorGrabMode::Locked {
        cursor.visible = false;
        cursor.grab_mode = CursorGrabMode::Locked;
    }
    if keys.just_pressed(KeyCode::Escape) && cursor.grab_mode != CursorGrabMode::None {
        cursor.visible = true;
        cursor.grab_mode = CursorGrabMode::None;
    }
}

pub fn rotate_camera(
    time: Res<Time>,
    motion: Res<AccumulatedMouseMotion>,
    mut cursor_moved: MessageReader<CursorMoved>,
    input: Res<PlayerInput>,
    windows: Query<(&Window, &CursorOptions), With<PrimaryWindow>>,
    mut camera: Query<&mut FollowCam>,
) {
    let mut cursor_delta = Vec2::ZERO;
    for event in cursor_moved.read() {
        if let Some(delta) = event.delta {
            cursor_delta += delta;
        }
    }

    let mut is_locked = false;
    if let Ok((window, cursor)) = windows.single() {
        if !window.focused {
            return;
        }
        is_locked = cursor.grab_mode == CursorGrabMode::Locked;
    }

    let Ok(mut cam) = camera.single_mut() else {
        return;
    };

    let mouse_delta = if motion.delta != Vec2::ZERO {
        motion.delta
    } else if !is_locked {
        cursor_delta
    } else {
        Vec2::ZERO
    };

    cam.yaw -= mouse_delta.x * MOUSE_YAW_SENSITIVITY;
    cam.pitch = (cam.pitch - mouse_delta.y * MOUSE_PITCH_SENSITIVITY).clamp(MIN_PITCH, MAX_PITCH);

    let dt = time.delta_secs();
    cam.yaw -= input.look_stick.x * STICK_YAW_SPEED * dt;
    cam.pitch = (cam.pitch + input.look_stick.y * STICK_PITCH_SPEED * dt).clamp(MIN_PITCH, MAX_PITCH);
}

pub fn follow_player(
    time: Res<Time>,
    session: Res<Session>,
    player: Query<&Transform, (With<LocalPlayer>, Without<FollowCam>)>,
    mut camera: Query<(&mut Transform, &FollowCam)>,
) {
    let Ok(player) = player.single() else {
        return;
    };
    let Ok((mut transform, cam)) = camera.single_mut() else {
        return;
    };
    let offset = Quat::from_euler(EulerRot::YXZ, cam.yaw, cam.pitch, 0.0) * Vec3::new(0.0, 0.0, 10.5);
    let shake = if session.tremor > 0.35 {
        let strength = ((session.tremor - 0.35) / 0.65).powi(2) * 0.24;
        let t = time.elapsed_secs() * 42.0;
        Vec3::new(t.sin(), (t * 1.37).cos(), (t * 0.83).sin()) * strength
    } else {
        Vec3::ZERO
    };
    let target = player.translation + Vec3::Y * 1.5 + shake;
    transform.translation = target + offset + Vec3::Y * 1.6;
    transform.translation.y = transform.translation.y.max(player.translation.y + 1.2);
    transform.look_at(target, Vec3::Y);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::cli::Cli;
    use crate::input::read_player_input;
    use crate::player::{move_local_player, Hero};
    use crate::session::Session;
    use bevy::time::TimeUpdateStrategy;
    use bevy_rapier3d::prelude::KinematicCharacterController;
    use std::time::Duration;

    #[test]
    fn forward_and_right_match_camera_look_direction() {
        let cam_zero = FollowCam {
            yaw: 0.0,
            pitch: -0.18,
        };
        assert!((cam_zero.forward_xz() - Vec3::NEG_Z).length() < 1e-5);
        assert!((cam_zero.right_xz() - Vec3::X).length() < 1e-5);

        let cam_left = FollowCam {
            yaw: std::f32::consts::FRAC_PI_2,
            pitch: -0.18,
        };
        assert!((cam_left.forward_xz() - Vec3::NEG_X).length() < 1e-5);
        assert!((cam_left.right_xz() - Vec3::NEG_Z).length() < 1e-5);
    }

    #[test]
    fn mouse_rotation_and_keyboard_movement_work_on_same_frame() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .insert_resource(Session::from_cli(&Cli { seed: 7 }))
            .init_resource::<ButtonInput<KeyCode>>()
            .init_resource::<PlayerInput>()
            .init_resource::<AccumulatedMouseMotion>()
            .add_message::<CursorMoved>()
            .add_systems(
                Update,
                (read_player_input, rotate_camera, move_local_player).chain(),
            );

        let cam_entity = app
            .world_mut()
            .spawn(FollowCam {
                yaw: 0.0,
                pitch: -0.18,
            })
            .id();
        let spawn = app.world().resource::<Session>().map.spawns[0];
        let player_entity = app
            .world_mut()
            .spawn((
                LocalPlayer,
                Hero {
                    grounded: true,
                    ..default()
                },
                Transform::from_xyz(spawn.x, spawn.y, spawn.z),
                KinematicCharacterController::default(),
            ))
            .id();

        // Prime initial frame delta.
        app.update();

        // Simultaneously rotate camera with mouse and walk forward with W.
        app.world_mut()
            .resource_mut::<AccumulatedMouseMotion>()
            .delta = Vec2::new(-120.0, -20.0);
        app.world_mut()
            .resource_mut::<ButtonInput<KeyCode>>()
            .press(KeyCode::KeyW);

        app.update();

        let cam = app.world().get::<FollowCam>(cam_entity).unwrap();
        let expected_yaw = 120.0 * MOUSE_YAW_SENSITIVITY;
        assert!((cam.yaw - expected_yaw).abs() < 1e-5);

        let controller = app
            .world()
            .get::<KinematicCharacterController>(player_entity)
            .unwrap();
        let step = controller.translation.expect("player should move this frame");
        let horizontal = Vec3::new(step.x, 0.0, step.z).normalize();
        let expected_dir = cam.forward_xz();
        assert!(
            horizontal.dot(expected_dir) > 0.999,
            "expected movement {horizontal:?} to align with rotated camera forward {expected_dir:?}"
        );
    }

    #[test]
    fn cursor_moved_fallback_rotates_when_unlocked_without_raw_motion() {
        let mut app = App::new();
        app.add_plugins(MinimalPlugins)
            .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_millis(16)))
            .init_resource::<PlayerInput>()
            .init_resource::<AccumulatedMouseMotion>()
            .add_message::<CursorMoved>()
            .add_systems(Update, rotate_camera);

        let win_entity = app
            .world_mut()
            .spawn((
                Window {
                    focused: true,
                    ..default()
                },
                CursorOptions::default(),
                PrimaryWindow,
            ))
            .id();
        let cam_entity = app
            .world_mut()
            .spawn(FollowCam {
                yaw: 0.0,
                pitch: -0.18,
            })
            .id();

        app.world_mut().write_message(CursorMoved {
            window: win_entity,
            position: Vec2::new(100.0, 100.0),
            delta: Some(Vec2::new(50.0, 0.0)),
        });

        app.update();

        let cam = app.world().get::<FollowCam>(cam_entity).unwrap();
        assert!((cam.yaw - (-50.0 * MOUSE_YAW_SENSITIVITY)).abs() < 1e-5);
    }
}
