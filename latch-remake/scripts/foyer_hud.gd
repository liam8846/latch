class_name FoyerHud
extends CanvasLayer

signal begin_requested
signal resume_requested
signal restart_requested
signal close_requested
signal clock_adjusted(hours: int, minutes: int)
signal clock_confirmed

const INK := Color("#17201e")
const PAPER := Color("#f3e7ce")
const MUTED := Color("#b7bdab")
const BRASS := Color("#d6ac72")
const FONT: Font = preload("res://assets/fonts/noto-sans-tc.woff2")

var _hud: Control
var _status: Label
var _target: Label
var _reticle: Label
var _notice: Label
var _shade: ColorRect
var _modal: VBoxContainer
var _clock_label: Label
var _clock_feedback: Label
var _notice_time := 0.0


func _ready() -> void:
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var theme := Theme.new()
	theme.default_font = FONT
	theme.default_font_size = 18
	root.theme = theme
	add_child(root)

	_hud = Control.new()
	_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(_hud)
	_hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var header := VBoxContainer.new()
	header.position = Vector2(28, 21)
	_hud.add_child(header)
	header.add_child(_label("LATCH  /  老宅玄關", 15, PAPER))
	_status = _label("", 13, MUTED)
	header.add_child(_status)

	_reticle = _hud_label("+", 20, 0.50, 0.50)
	_target = _hud_label("", 17, 0.50, 0.62)
	_notice = _hud_label("", 17, 0.50, 0.83)
	var help := _hud_label("W A S D  移動     E  互動     Esc  暫停", 13, 0.50, 0.955)
	help.add_theme_color_override("font_color", MUTED)

	_shade = ColorRect.new()
	_shade.color = Color(0.04, 0.06, 0.055, 0.49)
	root.add_child(_shade)
	_shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	var center := CenterContainer.new()
	_shade.add_child(center)
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var panel := PanelContainer.new()
	panel.custom_minimum_size.x = 440
	var style := _box(INK, Color("#947454"))
	style.content_margin_left = 34
	style.content_margin_right = 34
	style.content_margin_top = 31
	style.content_margin_bottom = 29
	panel.add_theme_stylebox_override("panel", style)
	center.add_child(panel)
	_modal = VBoxContainer.new()
	_modal.add_theme_constant_override("separation", 10)
	panel.add_child(_modal)


func _process(delta: float) -> void:
	_notice_time = maxf(0.0, _notice_time - delta)
	_notice.visible = _notice_time > 0.0


func show_title() -> void:
	_open_card("LATCH", "老宅玄關", "岸門已落閂。最後一班車過後，\n這間屋子就只剩下風聲。")
	_modal.add_child(_label("W A S D 移動 · 滑鼠或方向鍵環顧 · E 互動", 14, MUTED))
	_button("走進玄關", func() -> void: begin_requested.emit(), _modal, true)


func show_pause() -> void:
	_open_card("LATCH", "暫停", "回到玄關後可繼續探索。")
	_button("繼續探索", func() -> void: resume_requested.emit(), _modal, true)
	_button("重新開始", func() -> void: restart_requested.emit(), _modal)


func show_timetable() -> void:
	_open_card("海岸支線", "回程班次", "依表列時間從海岸返回老宅。")
	var table := GridContainer.new()
	table.columns = 4
	table.add_theme_constant_override("h_separation", 18)
	table.add_theme_constant_override("v_separation", 9)
	_modal.add_child(table)
	for heading: String in ["車次", "海岸發車", "老宅到站", "路線"]:
		table.add_child(_label(heading, 14, MUTED))
	for service in FoyerPuzzle.SERVICES:
		var fields: Array[String] = [
			service[0], FoyerPuzzle.time_text(service[1]),
			FoyerPuzzle.time_text(service[2]), FoyerPuzzle.track_text(service[3]),
		]
		for field in fields:
			table.add_child(_label(field, 18, PAPER))
	_reading_close()


func show_dispatch() -> void:
	_open_card("調度室", "夜班電報", "%s 因外港浪高折返，未進老宅站。\n其餘班次照表入站。" % FoyerPuzzle.CANCELLED_SERVICE)
	_reading_close()


func show_procedures() -> void:
	_open_card("岸門設備", "值班規程", "末班實際到站後，巡檢須滿 %d 分鐘。\n巡完才將當時的時刻校到掛鐘。" % FoyerPuzzle.INSPECTION_MINUTES)
	_modal.add_child(_label("按該班車由海岸返回老宅的路標順序扣桿。\n四支就位後扳門閂。牆上的線圖需熄燈查閱。", 17, PAPER))
	_reading_close()


func show_route_chart() -> void:
	_open_card("海岸支線", "回程線圖", "")
	_modal.add_child(FoyerRouteChart.new())
	_reading_close()


func _reading_close() -> void:
	_button("收起", func() -> void: close_requested.emit(), _modal, true)


func show_clock(puzzle: FoyerPuzzle) -> void:
	_open_card("玄關機關", "老式掛鐘", "")
	_clock_label = _label("", 43, BRASS)
	_clock_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_modal.add_child(_clock_label)
	var hour_controls := _clock_row("小時")
	_button("−1", func() -> void: clock_adjusted.emit(-1, 0), hour_controls)
	_button("+1", func() -> void: clock_adjusted.emit(1, 0), hour_controls, true)
	var minute_controls := _clock_row("分鐘")
	_button("−5", func() -> void: clock_adjusted.emit(0, -5), minute_controls)
	_button("+5", func() -> void: clock_adjusted.emit(0, 5), minute_controls)
	_clock_feedback = _label("", 16, MUTED)
	_modal.add_child(_clock_feedback)
	_button("扣回鐘蓋", func() -> void: clock_confirmed.emit(), _modal)
	_button("離開掛鐘", func() -> void: close_requested.emit(), _modal)
	update_clock(puzzle)


func update_clock(puzzle: FoyerPuzzle) -> void:
	if is_instance_valid(_clock_label):
		_clock_label.text = puzzle.clock_text()


func clock_feedback(message: String) -> void:
	if is_instance_valid(_clock_feedback):
		_clock_feedback.text = message


func show_complete() -> void:
	_open_card("LATCH", "玄關已通過", "門外傳來海浪聲。\n沿著岸邊的燈，下一站是潮汐信號室。")
	_button("重新探索玄關", func() -> void: restart_requested.emit(), _modal, true)


func show_play() -> void:
	_shade.hide()
	_hud.show()


func set_status(text: String) -> void:
	_status.text = text


func set_target(text: String) -> void:
	_target.text = "[ E ]  " + text if not text.is_empty() else ""
	_reticle.text = "◇" if not text.is_empty() else "+"
	_reticle.modulate = BRASS if not text.is_empty() else PAPER


func show_notice(text: String) -> void:
	_notice.text = text
	_notice_time = 0.0 if text.is_empty() else 4.2


func _open_card(kicker: String, title: String, description: String) -> void:
	_hud.hide()
	_shade.show()
	for child in _modal.get_children():
		_modal.remove_child(child)
		child.queue_free()
	_modal.add_child(_label(kicker, 15, BRASS))
	_modal.add_child(_label(title, 43, PAPER))
	if not description.is_empty():
		_modal.add_child(_label(description, 17, PAPER))


func _clock_row(name: String) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	_modal.add_child(row)
	var label := _label(name, 16, MUTED)
	label.custom_minimum_size.x = 105
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(label)
	return row


func _hud_label(text: String, size: int, x: float, y: float) -> Label:
	var label := _label(text, size, PAPER)
	_hud.add_child(label)
	label.anchor_left = x
	label.anchor_right = x
	label.anchor_top = y
	label.anchor_bottom = y
	label.offset_left = -330
	label.offset_right = 330
	label.offset_top = -20
	label.offset_bottom = 20
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.add_theme_color_override("font_outline_color", Color("#111716"))
	label.add_theme_constant_override("outline_size", 7)
	return label


func _label(text: String, size: int, tint: Color) -> Label:
	var label := Label.new()
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.text = text
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", tint)
	return label


func _button(text: String, action: Callable, parent: Container, focused := false) -> void:
	var button := Button.new()
	button.text = text
	button.custom_minimum_size = Vector2(70, 42)
	button.add_theme_color_override("font_color", PAPER)
	button.add_theme_color_override("font_hover_color", PAPER)
	button.add_theme_stylebox_override("normal", _box(Color("#26332f"), Color("#5b6455")))
	button.add_theme_stylebox_override("hover", _box(Color("#36443e"), BRASS))
	button.add_theme_stylebox_override("pressed", _box(Color("#47534a"), BRASS))
	button.add_theme_stylebox_override("focus", _box(Color.TRANSPARENT, BRASS))
	parent.add_child(button)
	button.pressed.connect(action)
	if focused:
		button.grab_focus.call_deferred()


func _box(fill: Color, border: Color) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.border_color = border
	box.set_border_width_all(1)
	box.set_corner_radius_all(3)
	return box
