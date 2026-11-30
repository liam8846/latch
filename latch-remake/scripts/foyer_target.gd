class_name FoyerTarget
extends StaticBody3D

enum Kind { SWITCH, TIMETABLE, CLOCK, LEVER, DOOR, DISPATCH, PROCEDURES, ROUTE_CHART }

@export var kind: Kind
@export var number: int
@export var prompt: String
