extends SceneTree

const ROOM := preload("res://scenes/foyer.tscn")
var _failures := 0


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	_test_rules()
	await _test_room()
	print("Foyer tests: %d failures." % _failures)
	quit(0 if _failures == 0 else 1)


func _test_rules() -> void:
	var puzzle := FoyerPuzzle.new()
	_check(puzzle.pull_lever(4) == FoyerPuzzle.Result.LOCKED, "preserves clock dependency")
	puzzle.adjust_clock(-9, -15)
	_check(puzzle.clock_text() == "23:55", "wraps hour and minute independently")
	_check(puzzle.confirm_clock() == FoyerPuzzle.Result.CLOCK_REJECTED, "rejects the wrong complete time")
	puzzle.adjust_clock(-1, -30)
	_check(not puzzle.clock_synced, "adjustment does not reveal a matching time")
	_check(puzzle.confirm_clock() == FoyerPuzzle.Result.CLOCK_SYNCED, "recognizes the inspected arrival time")
	puzzle.adjust_clock(1, 0)
	_check(puzzle.clock_text() == "22:25", "retains the confirmed clock time")
	_check(puzzle.pull_lever(4) == FoyerPuzzle.Result.LEVER_SELECTED, "an incorrect first lever is staged")
	_check(puzzle.try_latch() == FoyerPuzzle.Result.LEVERS_INCOMPLETE, "an incomplete attempt preserves the selection")
	_check(puzzle.lever_engaged(4), "does not discard an incomplete attempt")
	_check(puzzle.pull_lever(4) == FoyerPuzzle.Result.LEVER_RELEASED, "repeating a lever releases it")
	_check(not puzzle.lever_engaged(4), "released lever can be placed again")
	for lever: int in [4, 3, 2, 1]:
		_check(puzzle.pull_lever(lever) == FoyerPuzzle.Result.LEVER_SELECTED, "stages every lever without checking")
	_check(puzzle.try_latch() == FoyerPuzzle.Result.LEVERS_REJECTED, "rejects the other route upon submission")
	_check(puzzle.clock_synced and not puzzle.lever_engaged(4), "clears levers and keeps the solved clock")
	for lever: int in [3, 1, 4, 2]:
		_check(puzzle.pull_lever(lever) == FoyerPuzzle.Result.LEVER_SELECTED, "stages the valid route without checking")
	_check(not puzzle.door_unlocked, "selecting the fourth lever does not open the door")
	_check(puzzle.try_latch() == FoyerPuzzle.Result.DOOR_UNLOCKED, "committing the correct sequence unlocks the door")
	_check(puzzle.pull_lever(3) == FoyerPuzzle.Result.NO_CHANGE, "preserves unlocked state")


func _test_room() -> void:
	var room := ROOM.instantiate()
	root.add_child(room)
	var player: FoyerPlayer = room.get_node("Player")
	var hud: FoyerHud = room.get_node("Hud")
	var clue: Node3D = room.get_node("RouteBoard/Phosphor")
	var chart: FoyerTarget = room.get_node("RouteBoard/Target")
	var lights: Node3D = room.get_node("HouseLights")
	var door: AnimatableBody3D = room.get_node("Door")
	var door_target: FoyerTarget = door.get_node("Target")
	hud.begin_requested.emit()
	await physics_frame
	_check(player.controls_active and lights.visible and not clue.visible, "starts lit with the clue hidden")
	_check(chart.collision_layer == 0, "the route chart cannot be read while the lights are on")

	var switch: FoyerTarget = room.get_node("LightSwitch/Target")
	await _aim(player, switch, Vector3(-1.85, 0.035, 0.15))
	_check(player.target() == switch, "ray can reach the light switch")
	_interact(room)
	_check(clue.visible and not lights.visible, "switch exposes the dark clue")
	await _read(room, player, hud, chart, Vector3(1.95, 0.035, -3.8))
	await _read(room, player, hud, room.get_node("Timetable/Target"), Vector3(-1.85, 0.035, -1.55))
	await _read(room, player, hud, room.get_node("Dispatch/Target"), Vector3(-1.95, 0.035, -2.85))
	await _read(room, player, hud, room.get_node("Procedures/Target"), Vector3(-2.87, 0.035, -3.41))

	var clock: FoyerTarget = room.get_node("Clock/Target")
	await _aim(player, clock, Vector3(-1.92, 0.035, -3.43))
	_check(player.target() == clock, "ray can reach the clock")
	_interact(room)
	_check(not player.controls_active, "clock examination pauses movement")
	hud.clock_confirmed.emit()
	_check(not room._puzzle.clock_synced, "rejects bad time in the room")
	hud.clock_adjusted.emit(14, 0)
	hud.clock_adjusted.emit(0, 15)
	hud.clock_confirmed.emit()
	_check(room._puzzle.clock_synced, "confirms the valid time in the room")
	hud.close_requested.emit()

	await _stage_levers(room, player, [4, 3, 2, 1])
	await _aim(player, door_target, Vector3(0.0, 0.035, -3.42))
	_interact(room)
	_check(door_target.collision_layer == 2 and room._puzzle.clock_synced, "wrong route keeps the door locked and the clock set")
	await _stage_levers(room, player, [3, 1, 4, 2])
	_check(door_target.collision_layer == 2, "the door waits for the lever submission")
	await _aim(player, door_target, Vector3(0.0, 0.035, -3.42))
	_interact(room)
	_check(door_target.collision_layer == 0, "solved door stops capturing the interaction ray")
	await create_timer(1.0).timeout
	_check(door.rotation.y > PI / 2.0, "door opens on its hinge")

	player.global_position = Vector3(0, 0.035, -3.8)
	player.rotation = Vector3.ZERO
	player.view.rotation = Vector3.ZERO
	Input.action_press("move_forward")
	for frame in range(62):
		await physics_frame
	Input.action_release("move_forward")
	_check(player.position.z < -5.75 and not player.controls_active, "can walk through the door and finish")

	hud.restart_requested.emit()
	_check(lights.visible and not clue.visible, "restart restores lighting")
	_check(is_zero_approx(door.rotation.y) and door_target.collision_layer == 2, "restart closes the door")
	_check(player.position.z > 2.8 and player.controls_active, "restart returns the player to the entrance")
	var sound: AudioStreamPlayer = room.get_node("Sound")
	sound.stop()
	sound.stream = null
	await process_frame
	room.queue_free()
	await process_frame


func _read(room: Node, player: FoyerPlayer, hud: FoyerHud, target: FoyerTarget, from: Vector3) -> void:
	await _aim(player, target, from)
	_check(player.target() == target, "ray reaches %s" % target.prompt)
	_interact(room)
	_check(not player.controls_active, "reading pauses movement")
	hud.close_requested.emit()


func _stage_levers(room: Node, player: FoyerPlayer, order: Array[int]) -> void:
	for index in order:
		var lever: FoyerTarget = room.get_node("Levers/Lever%d/Target" % index)
		var label: Label3D = lever.get_parent().get_node("Symbol")
		_check(label.text == FoyerPuzzle.MARK_SYMBOLS[FoyerPuzzle.LEVER_MARKS[index - 1]], "lever glyph matches its puzzle mark")
		await _aim(player, lever, Vector3(lever.global_position.x, 0.035, -3.42))
		_check(player.target() == lever, "ray reaches lever %d" % index)
		_interact(room)


func _aim(player: FoyerPlayer, target: FoyerTarget, from: Vector3) -> void:
	player.global_position = from
	player.velocity = Vector3.ZERO
	var point := target.global_position
	player.look_at(Vector3(point.x, from.y, point.z))
	player.view.look_at(point)
	await physics_frame
	await physics_frame


func _interact(room: Node) -> void:
	var action := InputEventAction.new()
	action.action = "interact"
	action.pressed = true
	room._unhandled_input(action)


func _check(condition: bool, description: String) -> void:
	if not condition:
		_failures += 1
		push_error("Check failed: " + description)
