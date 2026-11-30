class_name FoyerPlayer
extends CharacterBody3D

const SPEED := 2.8
const LOOK_SENSITIVITY := 0.0024
const KEYBOARD_LOOK_SPEED := 1.5
const GRAVITY := 12.0

@onready var view: Camera3D = $View
@onready var sight: RayCast3D = $View/Sight

var controls_active := false


func _unhandled_input(event: InputEvent) -> void:
	if controls_active and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and event is InputEventMouseMotion:
		turn(-event.screen_relative * LOOK_SENSITIVITY)


func _physics_process(delta: float) -> void:
	var movement := Vector2.ZERO
	if controls_active:
		movement = Input.get_vector("move_left", "move_right", "move_forward", "move_back")
		var look := Vector2(
			Input.get_axis("ui_right", "ui_left"),
			Input.get_axis("ui_down", "ui_up")
		)
		turn(look * KEYBOARD_LOOK_SPEED * delta)
	var direction := basis * Vector3(movement.x, 0.0, movement.y)
	velocity.x = direction.x * SPEED
	velocity.z = direction.z * SPEED
	velocity.y = 0.0 if is_on_floor() else velocity.y - GRAVITY * delta
	move_and_slide()


func turn(amount: Vector2) -> void:
	rotate_y(amount.x)
	view.rotation.x = clampf(view.rotation.x + amount.y, deg_to_rad(-76.0), deg_to_rad(76.0))


func target() -> FoyerTarget:
	sight.force_raycast_update()
	return sight.get_collider() as FoyerTarget


func reset_at(spawn: Transform3D) -> void:
	global_transform = spawn
	view.rotation.x = 0.0
	velocity = Vector3.ZERO
