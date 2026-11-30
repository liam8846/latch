class_name FoyerPuzzle
extends RefCounted

enum Result {
	CLOCK_SYNCED, CLOCK_REJECTED, LOCKED, LEVER_SELECTED, LEVER_RELEASED,
	LEVERS_INCOMPLETE, LEVERS_REJECTED, DOOR_UNLOCKED, NO_CHANGE,
}
enum Track { INNER, OUTER }
enum Mark { TRIANGLE, DIAMOND, CROSS, CIRCLE }

const SERVICES := [
	["C21", 21 * 60 + 10, 21 * 60 + 40, Track.INNER],
	["C24", 21 * 60 + 55, 22 * 60 + 20, Track.OUTER],
	["C27", 22 * 60 + 15, 22 * 60 + 45, Track.INNER],
]
const CANCELLED_SERVICE := "C27"
const INSPECTION_MINUTES := 5
const MARK_SYMBOLS: Array[String] = ["△", "◇", "＋", "○"]
const LEVER_MARKS: Array[int] = [Mark.TRIANGLE, Mark.DIAMOND, Mark.CROSS, Mark.CIRCLE]
const INNER_ROUTE: Array[int] = [Mark.CIRCLE, Mark.CROSS, Mark.DIAMOND, Mark.TRIANGLE]
const OUTER_ROUTE: Array[int] = [Mark.CROSS, Mark.TRIANGLE, Mark.CIRCLE, Mark.DIAMOND]

var hour := 8
var minute := 10
var light_on := true
var clock_synced := false
var door_unlocked := false
var _selected: Array[int] = []


func toggle_light() -> void:
	light_on = not light_on


func adjust_clock(hours: int, minutes: int) -> void:
	if not clock_synced:
		hour = posmod(hour + hours, 24)
		minute = posmod(minute + minutes, 60)


func confirm_clock() -> Result:
	if clock_synced:
		return Result.NO_CHANGE
	var service := _last_arrival()
	var closing_time := posmod(int(service[2]) + INSPECTION_MINUTES, 24 * 60)
	if hour * 60 + minute != closing_time:
		return Result.CLOCK_REJECTED
	clock_synced = true
	return Result.CLOCK_SYNCED


func pull_lever(number: int) -> Result:
	if not clock_synced:
		return Result.LOCKED
	if door_unlocked or number < 1 or number > LEVER_MARKS.size():
		return Result.NO_CHANGE
	var index := _selected.find(number)
	if index >= 0:
		_selected.remove_at(index)
		return Result.LEVER_RELEASED
	_selected.append(number)
	return Result.LEVER_SELECTED


func try_latch() -> Result:
	if door_unlocked:
		return Result.NO_CHANGE
	if not clock_synced:
		return Result.LOCKED
	if _selected.size() != LEVER_MARKS.size():
		return Result.LEVERS_INCOMPLETE
	var service := _last_arrival()
	var route := route_for(service[3])
	for index in route.size():
		if LEVER_MARKS[_selected[index] - 1] != route[index]:
			_selected.clear()
			return Result.LEVERS_REJECTED
	door_unlocked = true
	return Result.DOOR_UNLOCKED


func lever_engaged(number: int) -> bool:
	return _selected.has(number)


func clock_text() -> String:
	return time_text(hour * 60 + minute)


static func route_for(track: Track) -> Array[int]:
	return OUTER_ROUTE if track == Track.OUTER else INNER_ROUTE


static func track_text(track: Track) -> String:
	return "外線" if track == Track.OUTER else "內線"


static func time_text(minutes: int) -> String:
	@warning_ignore("integer_division")
	return "%02d:%02d" % [minutes / 60, minutes % 60]


static func _last_arrival() -> Array:
	var latest: Array = SERVICES[0]
	for service in SERVICES:
		if service[0] != CANCELLED_SERVICE and service[2] > latest[2]:
			latest = service
	return latest
