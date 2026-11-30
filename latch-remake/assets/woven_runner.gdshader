shader_type spatial;
render_mode diffuse_burley, specular_disabled;

float line_band(float coordinate, float center, float half_width) {
	float distance_to_line = abs(coordinate - center);
	float antialias = fwidth(coordinate);
	return 1.0 - smoothstep(half_width - antialias, half_width + antialias, distance_to_line);
}

void fragment() {
	vec2 edge = min(UV, vec2(1.0) - UV) * vec2(1.0, 4.73);
	float distance_to_edge = min(edge.x, edge.y);
	float stitching = line_band(distance_to_edge, 0.029, 0.003);
	float trim = line_band(distance_to_edge, 0.083, 0.013);
	vec2 tile = abs(fract(UV * vec2(3.0, 15.0)) - 0.5);
	float diamond = (1.0 - smoothstep(0.15, 0.23, tile.x + tile.y)) * step(0.11, distance_to_edge);
	float weave_x = sin(UV.x * 1256.0);
	float weave_y = sin(UV.y * 5940.0);
	float weave = mix(weave_x * weave_y * 0.027, 0.0, clamp(length(fwidth(UV) * vec2(200.0, 900.0)), 0.0, 1.0));
	vec3 wool = mix(vec3(0.038, 0.089, 0.094), vec3(0.074, 0.135, 0.135), diamond * 0.45);
	wool = mix(wool, vec3(0.25, 0.175, 0.089), max(trim * 0.77, stitching * 0.52));
	ALBEDO = wool * (1.0 + weave);
	ROUGHNESS = 1.0;
}
