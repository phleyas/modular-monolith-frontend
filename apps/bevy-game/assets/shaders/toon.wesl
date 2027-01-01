import bevy_pbr::render::{
    pbr_fragment::pbr_input_from_standard_material,
    pbr_functions::alpha_discard,
};

@if(PREPASS_PIPELINE)
import bevy_pbr::{
    prepass::io::{VertexOutput, FragmentOutput},
    deferred::functions::deferred_output,
};
@else
import bevy_pbr::render::{
    forward_io::{VertexOutput, FragmentOutput},
    pbr_functions::{apply_pbr_lighting, main_pass_post_lighting_processing},
};

struct ToonExtension {
    bands: f32,
    rim: f32,
    outline: f32,
    _pad: f32,
}

@group(constants::MATERIAL_BIND_GROUP) @binding(100)
var<uniform> toon: ToonExtension;

fn posterize(color: vec3<f32>, bands: f32) -> vec3<f32> {
    let luma = dot(color, vec3(0.299, 0.587, 0.114));
    let stepped = floor(luma * bands + 0.5) / max(bands, 1.0);
    let scale = select(1.0, stepped / max(luma, 0.001), luma > 0.001);
    return color * scale;
}

@fragment
fn fragment(
    in: VertexOutput,
    @builtin(front_facing) is_front: bool,
) -> FragmentOutput {
    var pbr_input = pbr_input_from_standard_material(in, is_front);
    pbr_input.material.base_color = alpha_discard(
        pbr_input.material.flags,
        pbr_input.material.alpha_cutoff,
        pbr_input.material.base_color
    );

    var out: FragmentOutput;
@if(PREPASS_PIPELINE) {
    out = deferred_output(in, pbr_input);
} @else {
    out.color = apply_pbr_lighting(pbr_input);
    let bands = select(3.0, toon.bands, toon.bands >= 1.0);
    let rim_strength = select(0.85, toon.rim, toon.rim > 0.0);
    out.color = vec4(posterize(out.color.rgb, bands), out.color.a);

    let ndotv = saturate(dot(pbr_input.N, pbr_input.V));
    let rim = pow(1.0 - ndotv, 2.4) * rim_strength;
    out.color = vec4(out.color.rgb + vec3(rim * 0.55, rim * 0.42, rim * 0.22), out.color.a);

    out.color = main_pass_post_lighting_processing(pbr_input, out.color);
}
    return out;
}
