use super::*;
use crate::{
    interaction::{self, Focus, FocusTarget},
    session::{UiCommand, UiCommands},
};
use bevy::time::TimeUpdateStrategy;
use latch::i18n::{Locale, Localizer};
use std::time::Duration;

mod mechanisms;

/// 建立無頭 Avian3D 測試 App，以固定 60Hz 手動步長驅動物理與互動系統。
fn test_app() -> App {
    let mut app = App::new();
    app.add_plugins((
        MinimalPlugins,
        TransformPlugin,
        PhysicsPlugins::default(),
        bevy::asset::AssetPlugin::default(),
    ))
    .insert_resource(TimeUpdateStrategy::ManualDuration(Duration::from_secs_f32(
        1.0 / 60.0,
    )))
    .insert_resource(Session {
        screen: Screen::Playing,
        ..Default::default()
    })
    .init_resource::<UiCommands>()
    .init_resource::<Focus>()
    .init_resource::<HeldProp>()
    .init_resource::<PhysicsReset>()
    .init_resource::<ButtonInput<KeyCode>>()
    .add_systems(
        Update,
        (
            interaction::act,
            apply_reset,
            animate_drawers,
            carry_held_prop,
            update_pressure_plate,
            interaction::focus_target,
        )
            .chain(),
    );
    app.finish();
    app
}

#[test]
fn held_prop_lifts_to_camera_and_triggers_plate_when_dropped() {
    let mut app = test_app();
    app.world_mut().spawn((
        Transform::from_xyz(0.0, 1.65, 0.0),
        Player {
            yaw: 0.0,
            pitch: 0.0,
        },
    ));
    let prop_home = Transform::from_xyz(0.0, 0.625, -1.5);
    let prop = app
        .world_mut()
        .spawn((
            prop_home,
            RigidBody::Dynamic,
            SleepingDisabled,
            Collider::cuboid(0.18, 0.10, 0.14),
            Mass(PropKind::Paperweight.mass_kg()),
            prop_layers(),
            Grabbable {
                kind: PropKind::Paperweight,
                home: prop_home,
            },
        ))
        .id();
    app.world_mut().spawn((
        Transform::from_xyz(0.0, 0.5, -1.5),
        RigidBody::Static,
        Collider::cuboid(2.0, 0.1, 2.0),
        world_layers(),
    ));
    app.world_mut().spawn((
        Transform::from_xyz(0.0, 0.58, -1.5),
        RigidBody::Kinematic,
        Collider::cuboid(0.52, 0.05, 0.52),
        world_layers(),
        PressurePlate {
            center: Vec3::new(0.0, 0.58, -1.5),
            half: Vec3::new(0.26, 0.05, 0.26),
            base_y: 0.58,
            travel: 0.035,
        },
    ));
    for _ in 0..10 {
        app.update();
    }
    app.world_mut().resource_mut::<HeldProp>().0 = Some((prop, PropKind::Paperweight));
    app.world_mut()
        .entity_mut(prop)
        .insert((GravityScale(0.0), CollisionLayers::NONE));
    for _ in 0..40 {
        app.update();
    }
    assert!(app.world().get::<Transform>(prop).unwrap().translation.y > 1.2);
    app.world_mut().resource_mut::<HeldProp>().0 = None;
    app.world_mut()
        .entity_mut(prop)
        .insert((GravityScale(1.0), prop_layers()));
    for _ in 0..80 {
        app.update();
    }
    assert_eq!(
        app.world().resource::<Session>().progress,
        Progress::LatchReleased
    );
}

#[test]
fn focus_target_hits_props_and_act_picks_them_up() {
    let mut app = test_app();
    app.world_mut().spawn((
        Transform::from_xyz(-0.8, 0.94, -2.85).with_scale(Vec3::new(2.65, 0.13, 1.12)),
        RigidBody::Static,
        Collider::cuboid(1.0, 1.0, 1.0),
        world_layers(),
    ));
    let book_home = Transform::from_xyz(-1.72, 1.06, -3.08);
    let book = app
        .world_mut()
        .spawn((
            book_home,
            RigidBody::Dynamic,
            SleepingDisabled,
            Collider::cuboid(0.46, 0.09, 0.30),
            Mass(PropKind::Book.mass_kg()),
            LinearDamping(0.6),
            AngularDamping(1.2),
            prop_layers(),
            Grabbable {
                kind: PropKind::Book,
                home: book_home,
            },
        ))
        .id();
    let player = app
        .world_mut()
        .spawn((
            Transform::from_xyz(-1.72, 1.65, -2.0)
                .looking_at(Vec3::new(-1.72, 1.06, -3.08), Vec3::Y),
            Player {
                yaw: 0.0,
                pitch: -0.5,
            },
        ))
        .id();
    for _ in 0..30 {
        app.update();
    }
    assert!(matches!(
        app.world().resource::<Focus>().0,
        Some(FocusTarget::Prop(e, PropKind::Book)) if e == book
    ));
    app.world_mut()
        .resource_mut::<UiCommands>()
        .0
        .push_back(UiCommand::Interact);
    app.update();
    assert!(app.world().resource::<HeldProp>().0.is_some());
    *app.world_mut().get_mut::<Transform>(player).unwrap() = Transform::from_xyz(-1.72, 1.65, -2.0);
    for _ in 0..40 {
        app.update();
    }
    assert!(app.world().get::<Transform>(book).unwrap().translation.y > 1.4);
}

#[test]
fn inventory_includes_held_objects_and_retains_the_letter_across_locales() {
    let mut text = Localizer::new(Locale::ZhHant).unwrap();
    let focus = Focus::default();
    assert_eq!(
        focus.inventory_text(Progress::Searching, &text),
        "未攜帶物品"
    );
    assert_eq!(
        focus.inventory_text(Progress::KeyHeld, &text),
        "黃銅鑰匙 · 一封信"
    );
    for (kind, chinese, english) in [
        (PropKind::Paperweight, "黃銅鎮紙", "Brass paperweight"),
        (PropKind::Book, "精裝書", "Hardcover book"),
        (PropKind::Box, "木盒", "Wooden box"),
        (PropKind::Vase, "黃銅瓶", "Brass vase"),
    ] {
        let focus = Focus(Some(FocusTarget::Drop(kind)));
        text.set_locale(Locale::ZhHant);
        assert_eq!(focus.inventory_text(Progress::Searching, &text), chinese);
        text.set_locale(Locale::En);
        assert_eq!(focus.inventory_text(Progress::Searching, &text), english);
        assert_eq!(
            focus.inventory_text(Progress::FoyerEntered, &text),
            format!("{english} · Brass key · A letter")
        );
    }
}

#[test]
fn pausing_for_a_hint_preserves_the_held_prop_until_drop_or_restart() {
    let mut app = test_app();
    let home = Transform::from_xyz(0.0, 1.2, -0.7);
    let prop = app
        .world_mut()
        .spawn((
            home,
            RigidBody::Dynamic,
            SleepingDisabled,
            Collider::cuboid(0.18, 0.10, 0.14),
            prop_layers(),
            Grabbable {
                kind: PropKind::Paperweight,
                home,
            },
        ))
        .id();
    app.world_mut().spawn((
        Transform::from_xyz(0.0, 1.65, 0.0),
        Player {
            yaw: 0.0,
            pitch: 0.0,
        },
    ));
    app.update();
    for last_action in [UiCommand::Interact, UiCommand::Restart] {
        app.world_mut().resource_mut::<Focus>().0 =
            Some(FocusTarget::Prop(prop, PropKind::Paperweight));
        send(&mut app, UiCommand::Interact);
        send(&mut app, UiCommand::Pause);
        let paused_position = app.world().get::<Transform>(prop).unwrap().translation;
        for _ in 0..90 {
            app.update();
        }
        assert_eq!(app.world().resource::<Session>().screen, Screen::Paused);
        assert_eq!(
            app.world().resource::<HeldProp>().0,
            Some((prop, PropKind::Paperweight))
        );
        assert!(
            app.world()
                .get::<Transform>(prop)
                .unwrap()
                .translation
                .distance(paused_position)
                < 1e-4
        );
        assert_eq!(app.world().get::<GravityScale>(prop).unwrap().0, 0.0);
        if last_action == UiCommand::Interact {
            send(&mut app, UiCommand::Resume);
            assert!(matches!(
                app.world().resource::<Focus>().0,
                Some(FocusTarget::Drop(PropKind::Paperweight))
            ));
        }
        send(&mut app, last_action);
        assert_eq!(app.world().resource::<Session>().screen, Screen::Playing);
        assert_eq!(app.world().resource::<HeldProp>().0, None);
        assert_eq!(app.world().get::<GravityScale>(prop).unwrap().0, 1.0);
    }
}

fn send(app: &mut App, command: UiCommand) {
    app.world_mut()
        .resource_mut::<UiCommands>()
        .0
        .push_back(command);
    app.update();
}
