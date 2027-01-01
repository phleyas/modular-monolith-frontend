use bevy::{
    asset::RenderAssetUsages,
    image::{ImageAddressMode, ImageFilterMode, ImageSampler, ImageSamplerDescriptor},
    prelude::*,
    render::render_resource::{Extent3d, TextureDimension, TextureFormat},
};
use std::path::Path;

#[derive(Resource, Clone)]
pub struct GameTextures {
    pub sand: Handle<Image>,
    pub rock: Handle<Image>,
    pub sietch: Handle<Image>,
    pub stillsuit: Handle<Image>,
    pub crate_tex: Handle<Image>,
    pub shard: Handle<Image>,
    pub plate: Handle<Image>,
    pub gate: Handle<Image>,
    pub scarf: Handle<Image>,
    pub cloak: Handle<Image>,
    pub shard_icon: Handle<Image>,
    pub dew: Handle<Image>,
}

pub fn load_or_paint(
    asset_server: &AssetServer,
    images: &mut Assets<Image>,
) -> GameTextures {
    GameTextures {
        sand: load_png(asset_server, images, "textures/sand_albedo.png", paint_sand),
        rock: load_png(asset_server, images, "textures/rock_albedo.png", paint_rock),
        sietch: load_png(asset_server, images, "textures/sietch_wall.png", paint_sietch),
        stillsuit: load_png(asset_server, images, "textures/stillsuit.png", paint_stillsuit),
        crate_tex: load_png(asset_server, images, "textures/puzzle_crate.png", paint_crate),
        shard: load_png(asset_server, images, "textures/sunshard.png", paint_shard),
        plate: load_png(asset_server, images, "textures/pressure_plate.png", paint_plate),
        gate: load_png(asset_server, images, "textures/sealed_gate.png", paint_gate),
        scarf: load_png(asset_server, images, "textures/scarf.png", paint_scarf),
        cloak: load_png(asset_server, images, "textures/cloak.png", paint_cloak),
        shard_icon: load_png(asset_server, images, "ui/sunshard_icon.png", paint_shard),
        dew: load_png(asset_server, images, "ui/heart_dew.png", paint_dew),
    }
}

fn load_png(
    asset_server: &AssetServer,
    images: &mut Assets<Image>,
    relative: &str,
    fallback: fn() -> Image,
) -> Handle<Image> {
    let path = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("assets")
        .join(relative);
    if path.exists() {
        asset_server
            .load_builder()
            .with_settings(|settings: &mut _| {
                *settings = bevy::image::ImageLoaderSettings {
                    sampler: ImageSampler::Descriptor(ImageSamplerDescriptor {
                        address_mode_u: ImageAddressMode::Repeat,
                        address_mode_v: ImageAddressMode::Repeat,
                        mag_filter: ImageFilterMode::Linear,
                        min_filter: ImageFilterMode::Linear,
                        ..default()
                    }),
                    ..default()
                }
            })
            .load(relative.to_string())
    } else {
        images.add(fallback())
    }
}

fn painted(width: u32, height: u32, mut pixel: impl FnMut(u32, u32) -> [u8; 4]) -> Image {
    let mut data = Vec::with_capacity((width * height * 4) as usize);
    for y in 0..height {
        for x in 0..width {
            data.extend_from_slice(&pixel(x, y));
        }
    }
    let mut image = Image::new(
        Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        },
        TextureDimension::D2,
        data,
        TextureFormat::Rgba8UnormSrgb,
        RenderAssetUsages::default(),
    );
    image.sampler = ImageSampler::Descriptor(ImageSamplerDescriptor {
        address_mode_u: ImageAddressMode::Repeat,
        address_mode_v: ImageAddressMode::Repeat,
        mag_filter: ImageFilterMode::Linear,
        min_filter: ImageFilterMode::Linear,
        ..default()
    });
    image
}

fn bands(value: f32, steps: f32) -> f32 {
    (value * steps).floor() / steps
}

fn paint_sand() -> Image {
    painted(256, 256, |x, y| {
        let wave = ((x as f32 * 0.18).sin() + (y as f32 * 0.07).cos()) * 0.5 + 0.5;
        let t = bands(wave, 3.0);
        [
            (214.0 + t * 28.0) as u8,
            (156.0 + t * 24.0) as u8,
            (78.0 + t * 10.0) as u8,
            255,
        ]
    })
}

fn paint_rock() -> Image {
    painted(256, 256, |x, y| {
        let n = (((x / 18) + (y / 22)) % 3) as f32 / 2.0;
        [
            (132.0 + n * 40.0) as u8,
            (78.0 + n * 22.0) as u8,
            (48.0 + n * 10.0) as u8,
            255,
        ]
    })
}

fn paint_sietch() -> Image {
    painted(256, 256, |x, y| {
        let brick = if (y / 16 + x / 32) % 2 == 0 { 1.0 } else { 0.82 };
        [
            (168.0 * brick) as u8,
            (122.0 * brick) as u8,
            (78.0 * brick) as u8,
            255,
        ]
    })
}

fn paint_stillsuit() -> Image {
    painted(128, 128, |x, y| {
        let tube = if x % 16 < 2 || y % 18 < 2 { 0.7 } else { 1.0 };
        [
            (176.0 * tube) as u8,
            (154.0 * tube) as u8,
            (112.0 * tube) as u8,
            255,
        ]
    })
}

fn paint_crate() -> Image {
    painted(128, 128, |x, y| {
        let edge = x < 8 || y < 8 || x > 119 || y > 119;
        if edge {
            [72, 42, 22, 255]
        } else {
            [156, 96, 42, 255]
        }
    })
}

fn paint_shard() -> Image {
    painted(128, 128, |x, y| {
        let dx = x as f32 - 64.0;
        let dy = y as f32 - 64.0;
        let d = (dx * dx + dy * dy).sqrt();
        if d < 28.0 {
            [86, 196, 255, 255]
        } else if d < 40.0 {
            [255, 168, 64, 255]
        } else {
            [32, 18, 12, 255]
        }
    })
}

fn paint_plate() -> Image {
    painted(128, 128, |x, y| {
        let dx = x as f32 - 64.0;
        let dy = y as f32 - 64.0;
        if dx * dx + dy * dy < 48.0 * 48.0 {
            [196, 132, 48, 255]
        } else {
            [64, 48, 36, 255]
        }
    })
}

fn paint_gate() -> Image {
    painted(128, 128, |x, y| {
        if x % 32 < 3 || y % 32 < 3 {
            [48, 32, 24, 255]
        } else {
            [120, 84, 52, 255]
        }
    })
}

fn paint_scarf() -> Image {
    painted(128, 128, |x, y| {
        let band = if (y / 10) % 2 == 0 { 1.0 } else { 0.82 };
        let edge = if !(6..=121).contains(&x) { 0.7 } else { 1.0 };
        [
            (196.0 * band * edge) as u8,
            (72.0 * band * edge) as u8,
            (42.0 * band * edge) as u8,
            255,
        ]
    })
}

fn paint_cloak() -> Image {
    painted(128, 128, |x, y| {
        let fold = ((x as f32 * 0.12).sin() * 0.5 + 0.5) * 0.18 + 0.82;
        let _ = y;
        [
            (168.0 * fold) as u8,
            (86.0 * fold) as u8,
            (48.0 * fold) as u8,
            255,
        ]
    })
}

fn paint_dew() -> Image {
    painted(128, 128, |x, y| {
        let dx = x as f32 - 64.0;
        let dy = y as f32 - 70.0;
        let heart = (dx * dx + (dy + dx.abs() * 0.35) * (dy + dx.abs() * 0.35)).sqrt();
        if heart < 36.0 {
            [86, 196, 255, 255]
        } else {
            [0, 0, 0, 0]
        }
    })
}
