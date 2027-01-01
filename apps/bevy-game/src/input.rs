use bevy::prelude::*;

const STICK_DEADZONE: f32 = 0.15;

#[derive(Resource, Default, Debug, Clone)]
pub struct PlayerInput {
    /// Camera-relative planar movement intent: x = right [-1..1], y = forward [-1..1].
    pub move_vec: Vec2,
    /// Camera look stick / arrow keys: x = turn right [-1..1], y = look up [-1..1].
    pub look_stick: Vec2,
    pub jump_just_pressed: bool,
    pub jump_pressed: bool,
    pub sprint_pressed: bool,
    pub interact_just_pressed: bool,
    pub call_just_pressed: bool,
    pub regenerate_just_pressed: bool,
    pub gamepad_connected: bool,
}

pub fn apply_radial_deadzone(raw: Vec2, deadzone: f32) -> Vec2 {
    let len = raw.length();
    if len <= deadzone {
        return Vec2::ZERO;
    }
    let scaled = ((len - deadzone) / (1.0 - deadzone)).clamp(0.0, 1.0);
    raw / len * scaled
}

pub fn read_player_input(
    keys: Res<ButtonInput<KeyCode>>,
    gamepads: Query<&Gamepad>,
    mut input: ResMut<PlayerInput>,
) {
    let mut move_vec = Vec2::ZERO;
    if keys.pressed(KeyCode::KeyW) {
        move_vec.y += 1.0;
    }
    if keys.pressed(KeyCode::KeyS) {
        move_vec.y -= 1.0;
    }
    if keys.pressed(KeyCode::KeyD) {
        move_vec.x += 1.0;
    }
    if keys.pressed(KeyCode::KeyA) {
        move_vec.x -= 1.0;
    }

    let mut look_stick = Vec2::ZERO;
    if keys.pressed(KeyCode::ArrowRight) {
        look_stick.x += 1.0;
    }
    if keys.pressed(KeyCode::ArrowLeft) {
        look_stick.x -= 1.0;
    }
    if keys.pressed(KeyCode::ArrowUp) {
        look_stick.y += 1.0;
    }
    if keys.pressed(KeyCode::ArrowDown) {
        look_stick.y -= 1.0;
    }

    let mut jump_just_pressed = keys.just_pressed(KeyCode::Space);
    let mut jump_pressed = keys.pressed(KeyCode::Space);
    let mut sprint_pressed =
        keys.pressed(KeyCode::ShiftLeft) || keys.pressed(KeyCode::ShiftRight);
    let mut interact_just_pressed = keys.just_pressed(KeyCode::KeyE);
    let mut call_just_pressed = keys.just_pressed(KeyCode::KeyQ);
    let mut regenerate_just_pressed = keys.just_pressed(KeyCode::KeyR);

    let mut gamepad_connected = false;
    for gamepad in &gamepads {
        gamepad_connected = true;

        let stick_move = apply_radial_deadzone(gamepad.left_stick(), STICK_DEADZONE);
        let dpad_move = gamepad.dpad();
        if stick_move != Vec2::ZERO {
            move_vec += stick_move;
        } else if dpad_move != Vec2::ZERO {
            move_vec += dpad_move;
        }

        let right_stick = apply_radial_deadzone(gamepad.right_stick(), STICK_DEADZONE);
        if right_stick != Vec2::ZERO {
            let mag = right_stick.length();
            let curved = right_stick / mag * mag.powf(1.35);
            look_stick += curved;
        }

        jump_just_pressed |= gamepad.just_pressed(GamepadButton::South);
        jump_pressed |= gamepad.pressed(GamepadButton::South);
        sprint_pressed |= gamepad.any_pressed([
            GamepadButton::East,
            GamepadButton::RightTrigger2,
            GamepadButton::LeftThumb,
        ]);
        interact_just_pressed |= gamepad.just_pressed(GamepadButton::West);
        call_just_pressed |=
            gamepad.any_just_pressed([GamepadButton::North, GamepadButton::LeftTrigger]);
        regenerate_just_pressed |= gamepad.just_pressed(GamepadButton::Select);
    }

    if move_vec.length_squared() > 1.0 {
        move_vec = move_vec.normalize();
    }
    if look_stick.length_squared() > 1.0 {
        look_stick = look_stick.normalize();
    }

    *input = PlayerInput {
        move_vec,
        look_stick,
        jump_just_pressed,
        jump_pressed,
        sprint_pressed,
        interact_just_pressed,
        call_just_pressed,
        regenerate_just_pressed,
        gamepad_connected,
    };
}

#[cfg(test)]
mod tests {
    use super::*;
    use bevy::input::gamepad::{
        GamepadAxis, GamepadConnection, GamepadConnectionEvent, RawGamepadAxisChangedEvent,
        RawGamepadButtonChangedEvent, RawGamepadEvent,
    };

    #[test]
    fn radial_deadzone_filters_drift_and_rescales_smoothly() {
        assert_eq!(apply_radial_deadzone(Vec2::new(0.08, -0.05), 0.15), Vec2::ZERO);
        let full = apply_radial_deadzone(Vec2::new(1.0, 0.0), 0.15);
        assert!((full.x - 1.0).abs() < 1e-5);
        let mid = apply_radial_deadzone(Vec2::new(0.575, 0.0), 0.15);
        assert!((mid.x - 0.5).abs() < 1e-4);
    }

    #[test]
    fn gamepad_sticks_and_buttons_populate_player_input() {
        let mut app = App::new();
        app.add_plugins((MinimalPlugins, bevy::input::InputPlugin))
            .init_resource::<PlayerInput>()
            .add_systems(Update, read_player_input);

        let pad = app.world_mut().spawn_empty().id();
        app.world_mut().write_message(GamepadConnectionEvent::new(
            pad,
            GamepadConnection::Connected {
                name: "Test Pad".into(),
                vendor_id: None,
                product_id: None,
            },
        ));
        app.update();

        app.world_mut()
            .write_message(RawGamepadEvent::Axis(RawGamepadAxisChangedEvent::new(
                pad,
                GamepadAxis::LeftStickY,
                0.8,
            )));
        app.world_mut()
            .write_message(RawGamepadEvent::Axis(RawGamepadAxisChangedEvent::new(
                pad,
                GamepadAxis::RightStickX,
                -0.9,
            )));
        app.world_mut()
            .write_message(RawGamepadEvent::Button(RawGamepadButtonChangedEvent::new(
                pad,
                GamepadButton::South,
                1.0,
            )));
        app.world_mut()
            .write_message(RawGamepadEvent::Button(RawGamepadButtonChangedEvent::new(
                pad,
                GamepadButton::West,
                1.0,
            )));
        app.update();

        let input = app.world().resource::<PlayerInput>();
        assert!(input.gamepad_connected);
        assert!(input.move_vec.y > 0.5, "left stick forward should set move_vec.y");
        assert!(input.look_stick.x < -0.5, "right stick left should set look_stick.x");
        assert!(input.jump_just_pressed && input.jump_pressed);
        assert!(input.interact_just_pressed);
    }
}
