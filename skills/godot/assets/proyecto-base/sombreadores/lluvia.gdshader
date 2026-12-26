// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// lluvia.gdshader: rayitas que viven en una caja alrededor de la cámara y reaparecen del otro lado. No usa partículas,
// así que cae igual en Forward+ y en Compatibility y no depende de cuándo empezó.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, skip_vertex_transform, fog_disabled;

uniform float cuanta = 0.;
uniform float cae = 0.;
uniform vec2 deriva = vec2(0.);
uniform vec2 aire = vec2(0.);
uniform vec3 color = vec3(.6, .7, .8);

varying float opaco;

void vertex() {
	vec4 g = INSTANCE_CUSTOM;
	vec3 lado = vec3(38., 24., 38.), ojo = CAMERA_POSITION_WORLD, p = g.xyz * lado;
	p.y -= cae * (.8 + .4 * g.w);
	p.xz += deriva;
	p = mod(p - ojo, lado) - lado * .5;
	vec3 baja = normalize(vec3(aire.x, -15., aire.y)), costado = normalize(cross(baja, normalize(p + 1e-3)));
	float d = length(p);
	vec3 w = ojo + p + baja * VERTEX.y * (.65 + .65 * g.w) + costado * VERTEX.x * .0075 * (1. + d * .05);
	opaco = step(g.w, cuanta) * smoothstep(19., 9., d) * smoothstep(.7, 2.4, d);
	VERTEX = (VIEW_MATRIX * vec4(w, 1.)).xyz;
	NORMAL = vec3(0., 0., 1.);
}

void fragment() {
	ALBEDO = color;
	ALPHA = opaco * .36 * smoothstep(0., .3, UV.y) * smoothstep(1., .6, UV.y);
}
