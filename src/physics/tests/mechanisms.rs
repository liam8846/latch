use super::*;
use crate::interaction::Target;
use latch::signal::Mirror;

fn player_at(position: Vec3) -> (Transform, Player) {
    (
        Transform::from_translation(position),
        Player {
            yaw: 0.0,
            pitch: 0.0,
        },
    )
}

fn drawer_at(position: Vec3) -> Drawer {
    Drawer {
        open: false,
        closed_position: position,
        open_offset: Vec3::Z * 0.58,
        progress: 0.0,
    }
}

fn prop_at(position: Vec3, kind: PropKind) -> (Transform, Position, Grabbable) {
    let home = Transform::from_translation(position);
    (home, Position(position), Grabbable { kind, home })
}

#[test]
fn drawer_moves_only_unheld_objects_inside_its_tray() {
    let mut app = App::new();
    app.add_plugins(MinimalPlugins)
        .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(
            1.0 / 60.0,
        )))
        .init_resource::<HeldProp>()
        .add_systems(Update, animate_drawers);
    let mut drawer = drawer_at(Vec3::ZERO);
    drawer.open = true;
    let tray = app
        .world_mut()
        .spawn((Transform::default(), Position(Vec3::ZERO), drawer))
        .id();
    let weight = app
        .world_mut()
        .spawn(prop_at(Vec3::ZERO, PropKind::Paperweight))
        .id();
    let held = app
        .world_mut()
        .spawn(prop_at(Vec3::ZERO, PropKind::Book))
        .id();
    app.world_mut().resource_mut::<HeldProp>().0 = Some((held, PropKind::Book));
    let outside = [
        Vec3::X * 0.4,
        Vec3::NEG_Z * 0.5,
        Vec3::NEG_Y * 0.2,
        Vec3::Y * 0.2,
    ]
    .map(|position| {
        (
            app.world_mut().spawn(prop_at(position, PropKind::Box)).id(),
            position,
        )
    });
    for _ in 0..95 {
        app.update();
    }
    let position = |app: &App, id| app.world().get::<Transform>(id).unwrap().translation;
    assert!((position(&app, tray).z - 0.58).abs() < 1e-4);
    assert!(position(&app, tray).distance(position(&app, weight)) < 1e-4);
    assert!(position(&app, held).length() < 1e-4);
    for (entity, original) in outside {
        assert!(position(&app, entity).distance(original) < 1e-4);
    }
    app.world_mut().get_mut::<Drawer>(tray).unwrap().open = false;
    for _ in 0..95 {
        app.update();
    }
    assert!(position(&app, weight).length() < 1e-4);
}

#[test]
fn aiming_at_a_drawer_opens_and_closes_it_and_ignores_a_stale_handle() {
    let mut app = test_app();
    app.world_mut().spawn(player_at(Vec3::ZERO));
    let origin = Vec3::NEG_Z * 2.0;
    let drawer = app
        .world_mut()
        .spawn((
            Transform::from_translation(origin),
            RigidBody::Kinematic,
            Collider::cuboid(0.8, 0.25, 0.5),
            world_layers(),
            drawer_at(origin),
        ))
        .id();
    for _ in 0..4 {
        app.update();
    }
    assert!(
        matches!(app.world().resource::<Focus>().0, Some(FocusTarget::Drawer(id, false)) if id == drawer)
    );
    send(&mut app, UiCommand::Interact);
    assert!(app.world().get::<Drawer>(drawer).unwrap().open);
    send(&mut app, UiCommand::Interact);
    assert!(!app.world().get::<Drawer>(drawer).unwrap().open);
    let revision = app.world().resource::<Session>().revision;
    app.world_mut().despawn(drawer);
    send(&mut app, UiCommand::Interact);
    assert_eq!(app.world().resource::<Session>().revision, revision);
}

#[test]
fn plate_counts_combined_mass_inside_its_edges_and_releases_the_bolt_once() {
    let mut app = test_app();
    let plate = app
        .world_mut()
        .spawn((
            Transform::default(),
            Position(Vec3::ZERO),
            PressurePlate {
                center: Vec3::ZERO,
                half: Vec3::new(0.25, 0.02, 0.25),
                base_y: 0.0,
                travel: 0.035,
            },
        ))
        .id();
    let bolt = app
        .world_mut()
        .spawn((
            Transform::default(),
            LatchBolt {
                locked_y: 0.0,
                released_y: 0.08,
            },
        ))
        .id();
    for position in [
        Vec3::X * 0.4,
        Vec3::Z * 0.4,
        Vec3::NEG_Y * 0.1,
        Vec3::Y * 0.5,
    ] {
        app.world_mut()
            .spawn(prop_at(position, PropKind::Paperweight));
    }
    app.world_mut()
        .spawn(prop_at(Vec3::Y * 0.03, PropKind::Vase));
    for _ in 0..5 {
        app.update();
    }
    assert_eq!(
        app.world().resource::<Session>().progress,
        Progress::Searching
    );
    assert!(
        app.world()
            .get::<Transform>(bolt)
            .unwrap()
            .translation
            .y
            .abs()
            < 1e-5
    );
    let extra = app
        .world_mut()
        .spawn(prop_at(Vec3::X * 0.15, PropKind::Box))
        .id();
    for _ in 0..90 {
        app.update();
    }
    let session = app.world().resource::<Session>();
    assert_eq!(session.progress, Progress::LatchReleased);
    assert_eq!(session.revision, 1);
    assert!((app.world().get::<Transform>(bolt).unwrap().translation.y - 0.08).abs() < 2e-4);
    assert!((app.world().get::<Position>(plate).unwrap().0.y + 0.035).abs() < 2e-4);
    app.world_mut().despawn(extra);
    app.update();
    assert_eq!(
        app.world().resource::<Session>().progress,
        Progress::LatchReleased
    );
}

#[test]
fn ray_stops_at_opaque_objects_and_only_targets_mirrors_until_both_lamps_light() {
    let mut app = test_app();
    app.world_mut().spawn(player_at(Vec3::ZERO));
    let panel = app
        .world_mut()
        .spawn((
            Transform::from_xyz(0.0, 0.0, -2.0),
            RigidBody::Static,
            Collider::cuboid(0.4, 0.4, 0.05),
            interactable_layers(),
            Target::SignalMirror(Mirror::A),
        ))
        .id();
    let wall = app
        .world_mut()
        .spawn((
            Transform::from_xyz(0.0, 0.0, -1.0),
            RigidBody::Static,
            Collider::cuboid(0.4, 0.4, 0.1),
            world_layers(),
        ))
        .id();
    app.world_mut().resource_mut::<Session>().progress = Progress::SignalRoom;
    for _ in 0..4 {
        app.update();
    }
    assert!(app.world().resource::<Focus>().0.is_none());
    app.world_mut().despawn(wall);
    for _ in 0..4 {
        app.update();
    }
    assert!(matches!(
        app.world().resource::<Focus>().0,
        Some(FocusTarget::Static(Target::SignalMirror(Mirror::A)))
    ));
    app.world_mut().resource_mut::<Session>().progress = Progress::RelayPowered;
    app.update();
    assert!(app.world().resource::<Focus>().0.is_none());
    app.world_mut().entity_mut(panel).insert(Target::SignalGate);
    app.update();
    assert!(matches!(
        app.world().resource::<Focus>().0,
        Some(FocusTarget::Static(Target::SignalGate))
    ));
}

#[test]
fn disappearing_objects_and_repeated_drop_input_cannot_leave_a_phantom_item() {
    let mut app = test_app();
    let prop = app
        .world_mut()
        .spawn((
            prop_at(Vec3::Y, PropKind::Box),
            RigidBody::Dynamic,
            Collider::cuboid(0.1, 0.1, 0.1),
            prop_layers(),
        ))
        .id();
    app.update();
    let pick = FocusTarget::Prop(prop, PropKind::Box);
    app.world_mut().resource_mut::<Focus>().0 = Some(pick);
    send(&mut app, UiCommand::Interact);
    assert!(app.world().resource::<HeldProp>().0.is_some());
    app.world_mut().despawn(prop);
    app.update();
    assert!(app.world().resource::<HeldProp>().0.is_none());
    for action in [pick, FocusTarget::Drop(PropKind::Box)] {
        app.world_mut().resource_mut::<Focus>().0 = Some(action);
        send(&mut app, UiCommand::Interact);
        assert!(app.world().resource::<HeldProp>().0.is_none());
    }
}
