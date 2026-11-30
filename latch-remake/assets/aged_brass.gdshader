shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

varying vec3 metal_position;

float hash_cell(vec2 cell) {
	return fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
}

float grain(vec2 point) {
	vec2 cell = floor(point);
	vec2 blend = smoothstep(vec2(0.0), vec2(1.0), fract(point));
	return mix(
		mix(hash_cell(cell), hash_cell(cell + vec2(1.0, 0.0)), blend.x),
		mix(hash_cell(cell + vec2(0.0, 1.0)), hash_cell(cell + vec2(1.0, 1.0)), blend.x),
		blend.y
	);
}

void vertex() {
	metal_position = VERTEX;
}

void fragment() {
	vec2 surface = metal_position.xy + metal_position.z * vec2(0.36, 0.70);
	float tarnish = grain(surface * 24.0);
	float scratches = grain(surface * vec2(72.0, 280.0));
	float polish = smoothstep(0.10, 0.90, tarnish * 0.84 + scratches * 0.16);
	ALBEDO = mix(vec3(0.30, 0.18, 0.076), vec3(0.66, 0.45, 0.22), polish);
	METALLIC = mix(0.36, 0.76, polish);
	ROUGHNESS = mix(0.72, 0.32, polish);
}
