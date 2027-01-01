use bevy::{
    material::OpaqueRendererMethod,
    pbr::{ExtendedMaterial, MaterialExtension},
    prelude::*,
    render::render_resource::AsBindGroup,
    shader::ShaderRef,
};

const TOON_SHADER: &str = "shaders/toon.wesl";

pub type ToonMaterial = ExtendedMaterial<StandardMaterial, ToonExtension>;

#[derive(Asset, AsBindGroup, Reflect, Debug, Clone)]
pub struct ToonExtension {
    #[uniform(100)]
    pub bands: f32,
    #[uniform(100)]
    pub rim: f32,
    #[uniform(100)]
    pub outline: f32,
    #[uniform(100)]
    pub pad: f32,
}

impl Default for ToonExtension {
    fn default() -> Self {
        Self {
            bands: 3.0,
            rim: 0.85,
            outline: 1.0,
            pad: 0.0,
        }
    }
}

impl MaterialExtension for ToonExtension {
    fn fragment_shader() -> ShaderRef {
        TOON_SHADER.into()
    }

    fn deferred_fragment_shader() -> ShaderRef {
        TOON_SHADER.into()
    }
}

pub struct ToonPlugin;

impl Plugin for ToonPlugin {
    fn build(&self, app: &mut App) {
        app.add_plugins(MaterialPlugin::<ToonMaterial>::default());
    }
}

pub fn painted(
    color: Color,
    texture: Option<Handle<Image>>,
) -> StandardMaterial {
    StandardMaterial {
        base_color: color,
        base_color_texture: texture,
        perceptual_roughness: 1.0,
        metallic: 0.0,
        reflectance: 0.08,
        opaque_render_method: OpaqueRendererMethod::Forward,
        ..default()
    }
}

pub fn outline_material() -> StandardMaterial {
    StandardMaterial {
        base_color: Color::srgb(0.05, 0.03, 0.02),
        unlit: true,
        cull_mode: Some(bevy::render::render_resource::Face::Front),
        ..default()
    }
}
