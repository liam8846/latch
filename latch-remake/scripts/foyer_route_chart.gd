class_name FoyerRouteChart
extends Control

const START := Vector2(35.0, 91.0)
const FINISH := Vector2(425.0, 91.0)
const MARK_POSITIONS: Array[Vector2] = [
	Vector2(315.0, 36.0), Vector2(315.0, 146.0),
	Vector2(148.0, 36.0), Vector2(148.0, 146.0),
]
const PAPER := Color("#152423")
const OUTER_INK := Color("#edc88b")
const INNER_INK := Color("#90bfbb")


func _ready() -> void:
	custom_minimum_size = Vector2(460.0, 208.0)
	mouse_filter = MOUSE_FILTER_IGNORE


func _draw() -> void:
	draw_style_box(_background(), Rect2(Vector2.ZERO, size))
	_draw_route(FoyerPuzzle.Track.INNER, INNER_INK, true)
	_draw_route(FoyerPuzzle.Track.OUTER, OUTER_INK, false)
	for index in MARK_POSITIONS.size():
		var point := MARK_POSITIONS[index]
		draw_circle(point, 18.0, PAPER, true, -1.0, true)
		draw_arc(point, 18.0, 0.0, TAU, 24, Color("#75938b"), 1.3, true)
		_center_text(FoyerPuzzle.MARK_SYMBOLS[index], point, 22)
	for endpoint: Vector2 in [START, FINISH]:
		draw_circle(endpoint, 4.0, Color("#e2d3b4"), true, -1.0, true)
	_center_text("海岸", START + Vector2(0.0, 32.0), 15)
	_center_text("老宅", FINISH + Vector2(0.0, 32.0), 15)
	draw_line(Vector2(110.0, 183.0), Vector2(152.0, 183.0), OUTER_INK, 2.5, true)
	_center_text("外線", Vector2(177.0, 183.0), 15)
	draw_dashed_line(Vector2(265.0, 183.0), Vector2(307.0, 183.0), INNER_INK, 2.5, 7.0, false, true)
	_center_text("內線", Vector2(331.0, 183.0), 15)


func _draw_route(track: FoyerPuzzle.Track, color: Color, dashed: bool) -> void:
	var points := PackedVector2Array([START])
	for mark in FoyerPuzzle.route_for(track):
		points.append(MARK_POSITIONS[mark])
	points.append(FINISH)
	for index in range(1, points.size()):
		if dashed:
			draw_dashed_line(points[index - 1], points[index], color, 2.5, 8.0, false, true)
		else:
			draw_line(points[index - 1], points[index], color, 2.5, true)


func _center_text(content: String, point: Vector2, font_size: int) -> void:
	var font := get_theme_default_font()
	var width := font.get_string_size(content, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	draw_string(
		font, point + Vector2(-width / 2.0, font_size * 0.32), content,
		HORIZONTAL_ALIGNMENT_LEFT, -1, font_size, Color("#f3e7ce")
	)


func _background() -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = PAPER
	style.border_color = Color("#4a685f")
	style.set_border_width_all(1)
	style.set_corner_radius_all(3)
	return style
