extends Node3D

enum Screen { TITLE, PLAY, PAUSE, READING, CLOCK, COMPLETE }

const SWITCH_CLICK := preload("res://assets/audio/switch.wav")
const CLOCK_CHIME := preload("res://assets/audio/chime.wav")
const LEVER_CLICK := preload("res://assets/audio/lever.wav")
const LEVER_RESET := preload("res://assets/audio/reset.wav")
const DOOR_UNLATCH := preload("res://assets/audio/unlatch.wav")

@onready var player: FoyerPlayer = $Player
@onready var hud: FoyerHud = $Hud
@onready var sound: AudioStreamPlayer = $Sound
@onready var spawn: Marker3D = $Spawn
@onready var hour_hand: Node3D = $Clock/Hour
@onready var minute_hand: Node3D = $Clock/Minute
@onready var pendulum: Node3D = $Clock/Pendulum
@onready var lights: Node3D = $HouseLights
@onready var marks: Node3D = $RouteBoard/Phosphor
@onready var chart_target: FoyerTarget = $RouteBoard/Target
@onready var levers: Node3D = $Levers
@onready var door: AnimatableBody3D = $Door
@onready var door_target: FoyerTarget = $Door/Target
@onready var switch_toggle: Node3D = $LightSwitch/Toggle

var _puzzle := FoyerPuzzle.new()
var _screen := Screen.TITLE
var _captured := false
var _clock_phase := 0.0
var _door_tween: Tween


func _ready() -> void:
	hud.begin_requested.connect(_start_exploring)
	hud.resume_requested.connect(_start_exploring)
	hud.restart_requested.connect(_restart)
	hud.close_requested.connect(_start_exploring)
	hud.clock_adjusted.connect(_adjust_clock)
	hud.clock_confirmed.connect(_confirm_clock)
	_apply_puzzle()
	hud.show_title()


func _input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel") and not event.is_echo():
		match _screen:
			Screen.PLAY:
				_show_pause()
			Screen.PAUSE, Screen.READING, Screen.CLOCK:
				_start_exploring(false)
			_:
				return
		get_viewport().set_input_as_handled()


func _unhandled_input(event: InputEvent) -> void:
	if _screen != Screen.PLAY or event.is_echo():
		return
	if event.is_action_pressed("interact"):
		_interact(player.target())
		get_viewport().set_input_as_handled()
	elif event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			_interact(player.target())
		else:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		get_viewport().set_input_as_handled()


func _process(delta: float) -> void:
	if _puzzle.clock_synced:
		_clock_phase += delta
		pendulum.rotation.z = sin(_clock_phase * TAU * 0.66) * 0.17
	if _screen != Screen.PLAY:
		return
	if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_captured = true
	elif _captured:
		_show_pause()
		return
	var target := player.target()
	hud.set_target(target.prompt if target != null else "")
	if _puzzle.door_unlocked and player.position.z < -5.75:
		_set_screen(Screen.COMPLETE)
		hud.show_complete()


func _notification(event: int) -> void:
	if event == NOTIFICATION_APPLICATION_FOCUS_OUT and is_node_ready() and _screen == Screen.PLAY:
		_show_pause()


func _start_exploring(capture_mouse := true) -> void:
	_set_screen(Screen.PLAY)
	hud.show_play()
	if capture_mouse:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _show_pause() -> void:
	_set_screen(Screen.PAUSE)
	hud.show_pause()


func _set_screen(screen: Screen) -> void:
	_screen = screen
	player.controls_active = screen == Screen.PLAY
	if not player.controls_active:
		_captured = false
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _restart() -> void:
	if _door_tween and _door_tween.is_valid():
		_door_tween.kill()
	sound.stop()
	_puzzle = FoyerPuzzle.new()
	_clock_phase = 0.0
	door.rotation.y = 0.0
	pendulum.rotation.z = 0.0
	player.reset_at(spawn.global_transform)
	_apply_puzzle()
	hud.show_notice("")
	_start_exploring()


func _interact(target: FoyerTarget) -> void:
	if target == null:
		return
	match target.kind:
		FoyerTarget.Kind.SWITCH:
			_puzzle.toggle_light()
			_apply_puzzle()
			_play(SWITCH_CLICK)
			hud.show_notice("玄關亮了。" if _puzzle.light_on else "玄關暗了下來。")
		FoyerTarget.Kind.TIMETABLE:
			_set_screen(Screen.READING)
			hud.show_timetable()
		FoyerTarget.Kind.DISPATCH:
			_set_screen(Screen.READING)
			hud.show_dispatch()
		FoyerTarget.Kind.PROCEDURES:
			_set_screen(Screen.READING)
			hud.show_procedures()
		FoyerTarget.Kind.ROUTE_CHART:
			if not _puzzle.light_on:
				_set_screen(Screen.READING)
				hud.show_route_chart()
		FoyerTarget.Kind.CLOCK:
			_set_screen(Screen.CLOCK)
			hud.show_clock(_puzzle)
		FoyerTarget.Kind.LEVER:
			_pull_lever(target.number)
		FoyerTarget.Kind.DOOR:
			_try_latch()


func _adjust_clock(hours: int, minutes: int) -> void:
	if _puzzle.clock_synced:
		return
	_puzzle.adjust_clock(hours, minutes)
	_apply_puzzle()
	hud.update_clock(_puzzle)
	hud.clock_feedback("")
	_play(SWITCH_CLICK)


func _confirm_clock() -> void:
	match _puzzle.confirm_clock():
		FoyerPuzzle.Result.CLOCK_SYNCED:
			_apply_puzzle()
			hud.clock_feedback("鐘擺重新走動。")
			_play(CLOCK_CHIME)
		FoyerPuzzle.Result.CLOCK_REJECTED:
			hud.clock_feedback("鐘蓋扣上了，鐘擺一動不動。")
			_play(LEVER_RESET)


func _pull_lever(number: int) -> void:
	var result := _puzzle.pull_lever(number)
	_apply_puzzle()
	match result:
		FoyerPuzzle.Result.LOCKED:
			hud.show_notice("拉桿卡在原位。")
			_play(LEVER_RESET)
		FoyerPuzzle.Result.LEVER_SELECTED, FoyerPuzzle.Result.LEVER_RELEASED:
			_play(LEVER_CLICK)


func _try_latch() -> void:
	var result := _puzzle.try_latch()
	_apply_puzzle()
	match result:
		FoyerPuzzle.Result.LOCKED, FoyerPuzzle.Result.LEVERS_INCOMPLETE:
			hud.show_notice("門閂紋絲不動。")
			_play(LEVER_RESET)
		FoyerPuzzle.Result.LEVERS_REJECTED:
			hud.show_notice("門閂退回，四支拉桿一起彈起。")
			_play(LEVER_RESET)
		FoyerPuzzle.Result.DOOR_UNLOCKED:
			hud.show_notice("門閂退開了。沿著門外的燈往前走。")
			_play(DOOR_UNLATCH)
			_door_tween = create_tween()
			_door_tween.tween_property(door, "rotation:y", deg_to_rad(101.0), 0.9).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)


func _apply_puzzle() -> void:
	lights.visible = _puzzle.light_on
	marks.visible = not _puzzle.light_on
	chart_target.collision_layer = 0 if _puzzle.light_on else 2
	switch_toggle.rotation.x = -0.37 if _puzzle.light_on else 0.37
	hour_hand.rotation.z = -TAU * (float(_puzzle.hour % 12) + float(_puzzle.minute) / 60.0) / 12.0
	minute_hand.rotation.z = -TAU * float(_puzzle.minute) / 60.0
	for lever: Node3D in levers.get_children():
		var target: FoyerTarget = lever.get_node("Target")
		var pivot: Node3D = lever.get_node("Pivot")
		pivot.rotation.x = deg_to_rad(29.0 if _puzzle.lever_engaged(target.number) else -22.0)
	door_target.collision_layer = 0 if _puzzle.door_unlocked else 2
	if _puzzle.door_unlocked:
		hud.set_status("出口已開啟")
	elif _puzzle.clock_synced:
		hud.set_status("掛鐘走動中")
	else:
		hud.set_status("岸門已落閂")


func _play(stream: AudioStream) -> void:
	sound.stream = stream
	sound.play()
