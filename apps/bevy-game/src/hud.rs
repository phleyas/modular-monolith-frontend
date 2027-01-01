use crate::assets::GameTextures;
use crate::input::PlayerInput;
use crate::session::Session;
use bevy::prelude::*;

#[derive(Component)]
pub struct HudText;

pub fn spawn_hud(mut commands: Commands, textures: &GameTextures) {
    commands
        .spawn((
            Node {
                position_type: PositionType::Absolute,
                top: px(14),
                left: px(16),
                column_gap: px(8),
                align_items: AlignItems::Center,
                ..default()
            },
        ))
        .with_children(|row| {
            row.spawn((
                ImageNode::new(textures.dew.clone()),
                Node {
                    width: px(28),
                    height: px(28),
                    ..default()
                },
            ));
            row.spawn((
                ImageNode::new(textures.shard_icon.clone()),
                Node {
                    width: px(28),
                    height: px(28),
                    ..default()
                },
            ));
            row.spawn((
                HudText,
                Text::new(""),
                TextFont::from_font_size(18.0),
                TextColor(Color::srgb(0.18, 0.1, 0.05)),
            ));
        });
}

pub fn update_hud(
    session: Res<Session>,
    input: Res<PlayerInput>,
    mut hud: Query<&mut Text, With<HudText>>,
) {
    let Ok(mut text) = hud.single_mut() else {
        return;
    };
    let controls = if input.gamepad_connected {
        "LStick move   RStick look   A jump/glide/climb   X carry/seal/drop   Y call   B/RT sprint"
    } else {
        "WASD move   Space jump/glide/climb   Mouse/Arrows look   Q call   E carry/drop   Shift sprint"
    };
    let tremor_line = if session.tremor > 0.05 {
        let bars = (session.tremor * 8.0).round() as usize;
        let meter = format!("{}{}", "#".repeat(bars.min(8)), "-".repeat(8 - bars.min(8)));
        format!("   TREMOR [{meter}]")
    } else {
        String::new()
    };
    *text = Text::new(format!(
        "{}\nshards {}   seals {}/3{}\n{}",
        session.hint,
        session.shard_count(),
        session.seals_done,
        tremor_line,
        controls,
    ));
}
